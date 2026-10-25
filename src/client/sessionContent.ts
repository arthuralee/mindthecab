import {
  CONTENT_LIBRARY_URL, resolveLibraryLaunch,
  type ContentLibrary, type LibraryLaunch,
} from '../content/library';
import type { ContentManifest, ImportedService } from '../content/imported';
import type { ImportedTrain, ImportedPanel } from '../import/train';
import type { RemasteredManifest } from '../content/remastered';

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
  }
  const manifestUrl = launch?.manifestUrl ?? '/content/island-line/manifest.json';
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
  const panelUrl = service.panelUrl ?? '/content/island-line/panel.json';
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
  return { manifest, service, train, panel, launch, deliveryManifest };
}
