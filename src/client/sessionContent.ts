import { validateAnimatedCab } from '../content/cab';
import {
  CONTENT_LIBRARY_URL, resolveLibraryLaunch,
  type ContentLibrary, type LibraryLaunch,
} from '../content/library';
import type { ContentManifest, ImportedService } from '../content/imported';
import type { ImportedTrain, ImportedPanel } from '../import/train';
import type { RoutePackage, TrainPackage, RouteService, RouteFamilyPackage, TrainFamilyPackage } from '../content/packages';
import type { RemasteredManifest, CabDeliveryManifest } from '../content/remastered';

export async function readContentJson<T>(url: string, sha256?: string): Promise<T> {
  const response = await fetch(url);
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

export function sessionAppearance(
  session: { deliveryManifest: RemasteredManifest | null; launch: LibraryLaunch | null },
  search = location.search,
): 'original' | 'study' | 'remastered' {
  if (session.deliveryManifest) return 'remastered';
  // Saved checkpoint URLs keep their comparison modes; library packages own their appearance.
  if (session.launch) return 'original';
  const look = new URLSearchParams(search).get('look');
  return look === 'study' || look === 'remastered' ? look : 'original';
}

export async function loadSessionContent(search = location.search) {
  const selection = new URLSearchParams(search).get('service');
  let launch: LibraryLaunch | null = null;
  if (selection !== null) {
    const catalog = await readContentJson<ContentLibrary>(CONTENT_LIBRARY_URL);
    launch = resolveLibraryLaunch(catalog, selection);
  } else {
    // Checkpoint links redirect to the canonical owners once migration is present.
    const catalog = await readContentJson<ContentLibrary>(CONTENT_LIBRARY_URL);
    const look = new URLSearchParams(search).get('look');
    const checkpoint = look === 'remastered' ? 'island-line-remastered-a246-remastered' : 'island-line-a246';
    const candidate = catalog.launches.find(item => item.id === checkpoint);
    if (candidate?.routeManifestUrl && candidate.trainManifestUrl) launch = resolveLibraryLaunch(catalog, checkpoint);
    else throw new Error("The checkpoint is unavailable. Prepare the canonical content library, then select a service.");
  }
  if (launch?.routeManifestUrl && launch.trainManifestUrl) return loadOwnedPackages(launch);
  const manifestUrl = launch!.manifestUrl;
  const manifest = await readContentJson<ContentManifest>(manifestUrl);
  if (manifest.schemaVersion !== 2 || !manifest.serviceUrl || !manifest.trainUrl || !Array.isArray(manifest.files)) {
    throw new Error('Unsupported or incomplete service manifest. Rebuild the content library.');
  }
  const deliveryUrl = manifest.presentation?.deliveryManifestUrl;
  const packageRoot = manifestUrl.slice(0, manifestUrl.lastIndexOf('/') + 1);
  function ownUrl(url: string) {
    if (!url.startsWith(packageRoot) || new URL(url, 'https://content.invalid').pathname !== url) {
      throw new Error(`Delivery file escapes the selected package: ${url}`);
    }
  }
  if (deliveryUrl) {
    if (!launch) throw new Error('Packaged delivery requires a validated library entry.');
    for (const url of [deliveryUrl, manifest.serviceUrl, manifest.trainUrl]) ownUrl(url);
  }
  function pinnedFile(url: string) {
    const file = manifest.files.find(file => file.url === url);
    if (!file || !/^[a-f0-9]{64}$/.test(file.sha256)) {
      throw new Error(`Content file is absent from the selected manifest or lacks a valid hash: ${url}`);
    }
    return file;
  }
  const pinnedJson = <T>(url: string) => readContentJson<T>(url, pinnedFile(url).sha256);
  const service = await pinnedJson<ImportedService>(manifest.serviceUrl);
  const train = await pinnedJson<ImportedTrain>(manifest.trainUrl);
  if (launch && (
    manifest.id !== launch.id || train.definition.id !== launch.trainId ||
    service.scenario?.trainId !== launch.trainId ||
    service.scenario?.routeId !== launch.routeId || service.route?.id !== launch.routeId
  )) {
    throw new Error('Selected route and train do not match the library entry. Rebuild the content library.');
  }
  if (service.trainUrl !== manifest.trainUrl) {
    throw new Error('Selected service and train manifest do not match.');
  }
  if (!service.serviceStops.length) throw new Error('Selected service has no playable stops.');
  const panelUrl = service.panelUrl;
  if (!panelUrl) throw new Error("Selected train is missing its panel.");
  if (deliveryUrl) ownUrl(panelUrl);
  const panel = await pinnedJson<ImportedPanel>(panelUrl);
  let deliveryManifest: RemasteredManifest | null = null;
  if (deliveryUrl) {
    deliveryManifest = await pinnedJson<RemasteredManifest>(deliveryUrl);
    if (
      deliveryManifest.schemaVersion !== 3 || deliveryManifest.id !== launch!.id ||
      service.id !== launch!.id || deliveryManifest.serviceUrl !== manifest.serviceUrl ||
      deliveryManifest.trainUrl !== manifest.trainUrl || !deliveryManifest.resources ||
      !Array.isArray(deliveryManifest.chunks) || !Array.isArray(deliveryManifest.originalChunks)
    ) {
      throw new Error('Delivery identity or metadata URLs do not match the selected package.');
    }
    for (const url of [manifest.serviceUrl, manifest.trainUrl, panelUrl]) {
      const resource = Object.values(deliveryManifest.resources).find(file => file.url === url);
      if (!resource || resource.sha256 !== pinnedFile(url).sha256) {
        throw new Error(`Delivery metadata is not pinned consistently: ${url}`);
      }
    }
    for (const resource of Object.values(deliveryManifest.resources)) {
      ownUrl(resource.url);
      if (resource.sha256 !== pinnedFile(resource.url).sha256) {
        throw new Error(`Delivery resource is not pinned consistently: ${resource.url}`);
      }
    }
    for (const asset of Object.values(service.assets)) ownUrl(asset.url);
    if (!deliveryManifest.cab || !deliveryManifest.resources[deliveryManifest.cab.resourceId]) {
      throw new Error('Selected delivery is missing its cab resource.');
    }
  }
  return { manifest, service, train, panel, launch, deliveryManifest, cabDeliveryManifest: null as CabDeliveryManifest | null };
}


async function loadOwnedPackages(launch: LibraryLaunch) {
  const routeOwner = await readContentJson<RoutePackage | RouteFamilyPackage>(launch.routeManifestUrl!);
  const trainOwner = await readContentJson<TrainPackage | TrainFamilyPackage>(launch.trainManifestUrl!);
  function selectVariant(owner: RoutePackage | TrainPackage | RouteFamilyPackage | TrainFamilyPackage, kind: 'route' | 'train', id: string, familyId?: string) {
    if (owner.kind !== kind || !Array.isArray(owner.files)) throw new Error('Selected route and train do not match the library entry.');
    if (owner.schemaVersion === 1) {
      if (owner.id !== id || (familyId && familyId !== owner.id)) throw new Error('Selected variant does not match its package family.');
      return owner;
    }
    if (owner.schemaVersion !== 2 || !familyId || owner.id !== familyId || !owner.baseFamilyId || !['original', 'remastered'].includes(owner.edition)) throw new Error('Selected variant does not match its package family.');
    const variant = owner.variants?.[id];
    if (!variant || variant.id !== id) throw new Error('Selected variant is absent from its package family.');
    if (kind === 'route') {
      if (!('serviceUrl' in variant) || typeof variant.serviceUrl !== 'string') throw new Error('Selected route variant is missing its service.');
      return { ...owner, id: variant.id, serviceUrl: variant.serviceUrl, deliveryManifestUrl: 'deliveryManifestUrl' in variant ? variant.deliveryManifestUrl : undefined, presentation: { ...owner.presentation, ...variant.presentation } };
    }
    if (!('trainUrl' in variant) || typeof variant.trainUrl !== 'string' || !variant.assets || typeof variant.assets !== 'object') throw new Error('Selected train variant is incomplete.');
    return { ...owner, id: variant.id, trainUrl: variant.trainUrl, panelUrl: variant.panelUrl, assets: variant.assets, cabDeliveryManifestUrl: variant.cabDeliveryManifestUrl, presentation: { ...owner.presentation, ...variant.presentation } };
  }
  const route = selectVariant(routeOwner, 'route', launch.routeId, launch.routeFamilyId) as RoutePackage;
  const trainPackage = selectVariant(trainOwner, 'train', launch.trainId, launch.trainFamilyId) as TrainPackage;
  function ownerReader(owner: RoutePackage | TrainPackage, manifestUrl: string) {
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
  const routeReader = ownerReader(route, launch.routeManifestUrl!);
  const trainReader = ownerReader(trainPackage, launch.trainManifestUrl!);
  const source = await routeReader.json<RouteService>(route.serviceUrl);
  const train = await trainReader.json<ImportedTrain>(trainPackage.trainUrl);
  if (source.route.id !== route.id || train.definition.id !== trainPackage.id) throw new Error('Package definition identity does not match its owner.');
  for (const asset of Object.values(source.assets)) routeReader.own(asset.url);
  for (const asset of Object.values(trainPackage.assets)) trainReader.own(asset.url);
  if (!trainPackage.panelUrl) throw new Error('Selected train package is missing its panel.');
  const panel = await trainReader.json<ImportedPanel>(trainPackage.panelUrl);
  if(panel.animatedCab)validateAnimatedCab(panel.animatedCab,trainPackage.assets);
  for (const id of Object.keys(trainPackage.assets)) if (source.assets[id] && source.assets[id].url !== trainPackage.assets[id].url) throw new Error(`Route/train asset identity collision: ${id}`);
  const service: ImportedService = { ...source, ...launch.scenarioOverride, trainUrl: trainPackage.trainUrl, panelUrl: trainPackage.panelUrl, assets: { ...source.assets, ...trainPackage.assets }, scenario: { ...(launch.scenarioOverride?.scenario ?? source.scenario), routeId: route.id, trainId: trainPackage.id } };
  if (!service.serviceStops.length) throw new Error('Selected service has no playable stops.');
  type RouteDelivery = Omit<RemasteredManifest, 'cab' | 'serviceUrl' | 'trainUrl'>;
  const scenery = route.deliveryManifestUrl ? await routeReader.json<RouteDelivery>(route.deliveryManifestUrl) : null;
  const cab = trainPackage.cabDeliveryManifestUrl ? await trainReader.json<CabDeliveryManifest>(trainPackage.cabDeliveryManifestUrl) : null;
  for (const [delivery, reader, owner] of [[scenery, routeReader, route], [cab, trainReader, trainPackage]] as const) {
    if (!delivery) continue;
    if (delivery.schemaVersion !== 3 || delivery.id !== owner.id) throw new Error('Delivery identity does not match its owner.');
    for (const resource of Object.values(delivery.resources)) if (reader.own(resource.url).sha256 !== resource.sha256) throw new Error(`Delivery resource is not pinned consistently: ${resource.url}`);
  }
  let deliveryManifest: RemasteredManifest | null = null;
  if (cab && !cab.resources[cab.cab.resourceId]) throw new Error('Selected delivery is missing its cab resource.');
  if (scenery && cab) {
    const resources = { ...scenery.resources };
    for (const [id, resource] of Object.entries(cab.resources)) {
      if (resources[id] && resources[id].url !== resource.url) throw new Error(`Delivery resource identity collision: ${id}`);
      resources[id] = resource;
    }
    if (!resources[cab.cab.resourceId]) throw new Error('Selected delivery is missing its cab resource.');
    deliveryManifest = { ...scenery, id: launch.id, serviceUrl: route.serviceUrl, trainUrl: trainPackage.trainUrl, resources, cab: cab.cab };
  } else if (scenery) throw new Error('This streamed scenery package requires a dimensional cab delivery.');
  const manifest: ContentManifest = { schemaVersion: 2, id: launch.id, buildId: `${route.buildId}/${trainPackage.buildId}`, serviceUrl: route.serviceUrl, trainUrl: trainPackage.trainUrl, files: [...route.files, ...trainPackage.files], sources: [...route.sources, ...trainPackage.sources], referenceCommit: route.referenceCommit, presentation: { ...route.presentation, ...trainPackage.presentation } as ContentManifest['presentation'] };
  return { manifest, service, train, panel, launch, deliveryManifest, cabDeliveryManifest: cab && !scenery ? cab : null };
}
