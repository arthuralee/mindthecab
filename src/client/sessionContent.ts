import {validateScenery,validateSceneryWindow,validatePlatformDoors} from '../content/scenery';
import {validateAudioEnvironment} from '../content/audio';
import {validateBrightnessEvents} from '../content/brightness';
import { validateAnimatedCab } from '../content/cab';
import {
  CONTENT_LIBRARY_URL, resolveLibraryLaunch,
  type ContentLibrary, type PlayableLaunch,
} from '../content/library';
import type { ContentManifest, ImportedService } from '../content/imported';
import type { ImportedTrain, ImportedPanel } from '../import/train';
import { selectFamilyVariant, type RouteService, type RouteFamilyPackage, type TrainFamilyPackage } from '../content/packages';
import type { CabDeliveryManifest } from '../content/delivery';
import { contentUrl, setContentVersions } from './contentTransport';

export async function readContentJson<T>(url: string, sha256?: string): Promise<T> {
  const response = await fetch(contentUrl(url));
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  const bytes = await response.arrayBuffer();
  if (sha256) {
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const actual = [...new Uint8Array(digest)]
      .map(byte => byte.toString(16).padStart(2, '0')).join('');
    if (actual !== sha256) {
      throw new Error(`Content version changed while loading ${url}; reload to begin a consistent session.`);
    }
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}

export async function loadSessionContent(search = location.search) {
  const selection = new URLSearchParams(search).get('service');
  if (selection === null) throw new Error('No service selected. Choose a service from the content library.');
  const catalog = await readContentJson<ContentLibrary>(CONTENT_LIBRARY_URL);
  setContentVersions(catalog);
  const launch = resolveLibraryLaunch(catalog, selection);
  const routeTitle = catalog.routes.find(item => item.id === launch.routeId)?.title ?? launch.title ?? 'Service';
  const labels = {service: routeTitle, route: routeTitle, train: catalog.trains.find(item => item.id === launch.trainId)?.title ?? 'Train'};
  return loadOwnedPackages(launch, labels);
}

async function loadOwnedPackages(launch: PlayableLaunch, labels: {service: string; route: string; train: string}) {
  const [routeOwner, trainOwner] = await Promise.all([
    readContentJson<RouteFamilyPackage>(launch.routeManifestUrl),
    readContentJson<TrainFamilyPackage>(launch.trainManifestUrl),
  ]);
  const route = selectFamilyVariant(routeOwner, 'route', launch.routeFamilyId, launch.routeId);
  const trainPackage = selectFamilyVariant(trainOwner, 'train', launch.trainFamilyId, launch.trainId);
  if (route.deliveryManifestUrl) throw new Error('The route requires offline migration to standard placed assets.');
  if (typeof route.serviceUrl !== 'string') throw new Error('Selected route variant is missing its service.');
  if (typeof trainPackage.trainUrl !== 'string' || !trainPackage.assets) throw new Error('Selected train variant is incomplete.');
  function ownerReader(owner: RouteFamilyPackage | TrainFamilyPackage, manifestUrl: string) {
    const root = manifestUrl.slice(0, manifestUrl.lastIndexOf('/') + 1);
    const pins = new Map(owner.files.map(file => [file.url, file]));
    if (pins.size !== owner.files.length) throw new Error('Duplicate file URL in selected package manifest.');
    const own = (url: string) => {
      if (!url.startsWith(root) || new URL(url, 'https://content.invalid').pathname !== url) throw new Error(`Resource escapes the selected package: ${url}`);
      const file = pins.get(url);
      if (!file || !/^[a-f0-9]{64}$/.test(file.sha256)) throw new Error(`Content file is absent from the selected manifest or lacks a valid hash: ${url}`);
      return file;
    };
    for (const file of owner.files) own(file.url);
    return { own, json: <T>(url: string) => readContentJson<T>(url, own(url).sha256) };
  }
  const routeReader = ownerReader(routeOwner, launch.routeManifestUrl);
  const trainReader = ownerReader(trainOwner, launch.trainManifestUrl);
  const source = await routeReader.json<RouteService>(route.serviceUrl);
  const train = await trainReader.json<ImportedTrain>(trainPackage.trainUrl);
  if (source.route.id !== route.id || train.definition.id !== trainPackage.id) throw new Error('Package definition identity does not match its owner.');
  for (const asset of Object.values(source.assets)) asset.sha256=routeReader.own(asset.url).sha256;
  for (const asset of Object.values(trainPackage.assets)) asset.sha256=trainReader.own(asset.url).sha256;
  if (!trainPackage.panelUrl) throw new Error('Selected train package is missing its panel.');
  const panel = await trainReader.json<ImportedPanel>(trainPackage.panelUrl);
  if(source.scenery)validateScenery(source.scenery);
  for(const environment of source.scenery?.rendering?.environments??(source.scenery?.rendering?.environment?[source.scenery.rendering.environment]:[]))routeReader.own(environment.url);
  if(source.sceneryWindow)validateSceneryWindow(source.sceneryWindow);
  if(source.platformDoors)validatePlatformDoors(source.platformDoors,source.placements);
  if(source.audioEnvironment)validateAudioEnvironment(source.audioEnvironment);
  if(train.playback&&(!Number.isFinite(train.playback.outputGain)||train.playback.outputGain<0||train.playback.outputGain>1))throw new Error('Invalid saved train output gain');
  if(panel.animatedCab)validateAnimatedCab(panel.animatedCab,trainPackage.assets);
  for (const id of Object.keys(trainPackage.assets)) if (source.assets[id] && source.assets[id].url !== trainPackage.assets[id].url) throw new Error(`Route/train asset identity collision: ${id}`);
  const service: ImportedService = { ...source, ...launch.scenarioOverride, trainUrl: trainPackage.trainUrl, panelUrl: trainPackage.panelUrl, assets: { ...source.assets, ...trainPackage.assets }, scenario: { ...(launch.scenarioOverride?.scenario ?? source.scenario), routeId: route.id, trainId: trainPackage.id } };
  validateBrightnessEvents(service.brightnessEvents??[]);
  if (!service.serviceStops.length) throw new Error('Selected service has no playable stops.');
  const cab = trainPackage.cabDeliveryManifestUrl ? await trainReader.json<CabDeliveryManifest>(trainPackage.cabDeliveryManifestUrl) : null;
  if (cab) {
    if (cab.schemaVersion !== 3 || cab.id !== trainPackage.id) throw new Error('Delivery identity does not match its owner.');
    if (!cab.resources?.[cab.cab?.resourceId]) throw new Error('Selected delivery is missing its cab resource.');
    for (const resource of Object.values(cab.resources)) {
      if (trainReader.own(resource.url).sha256 !== resource.sha256) throw new Error(`Delivery resource is not pinned consistently: ${resource.url}`);
    }
  }
  const manifest = {
    id: launch.id,
    buildId: `${routeOwner.buildId}/${trainOwner.buildId}`,
    serviceUrl: route.serviceUrl,
    presentation: { ...routeOwner.presentation, ...route.presentation, ...trainOwner.presentation, ...trainPackage.presentation } as ContentManifest['presentation'],
  };
  return { manifest, service, train, panel, launch, labels, cabDeliveryManifest: cab };
}
