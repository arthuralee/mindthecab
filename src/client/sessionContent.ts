import { CONTENT_LIBRARY_URL, resolveLibraryLaunch, type ContentLibrary, type LibraryLaunch } from '../content/library';
import type { ContentManifest, ImportedService } from '../content/imported';
import type { ImportedTrain, ImportedPanel } from '../import/train';

export async function readContentJson<T>(url: string, sha256?: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  const bytes = await response.arrayBuffer();
  if (sha256) {
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const actual = [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
    if (actual !== sha256) throw new Error(`Content version changed while loading ${url}; reload to begin a consistent session.`);
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}

export async function loadSessionContent(search = location.search) {
  const params = new URLSearchParams(search);
  const selection = params.get('service');
  let launch: LibraryLaunch | null = null;
  if (selection !== null) {
    const catalog = await readContentJson<ContentLibrary>(CONTENT_LIBRARY_URL);
    launch = resolveLibraryLaunch(catalog, selection);
  }
  const manifest = await readContentJson<ContentManifest>(launch?.manifestUrl ?? '/content/island-line/manifest.json');
  if (manifest.schemaVersion !== 2 || !manifest.serviceUrl || !manifest.trainUrl || !Array.isArray(manifest.files)) throw new Error('Unsupported or incomplete service manifest. Rebuild the content library.');
  const pinnedJson = <T>(url: string) => {
    const file = manifest.files.find(file => file.url === url);
    if (!file) throw new Error(`Content file is absent from the selected manifest: ${url}`);
    return readContentJson<T>(url, file.sha256);
  };
  const service = await pinnedJson<ImportedService>(manifest.serviceUrl);
  const train = await pinnedJson<ImportedTrain>(manifest.trainUrl);
  if (launch && (manifest.id !== launch.id || train.definition.id !== launch.trainId || service.scenario?.trainId !== launch.trainId || service.scenario?.routeId !== launch.routeId || service.route?.id !== launch.routeId)) throw new Error('Selected route and train do not match the library entry. Rebuild the content library.');
  if (service.trainUrl !== manifest.trainUrl) throw new Error('Selected service and train manifest do not match.');
  if (!service.serviceStops.length) throw new Error('Selected service has no playable stops.');
  const panel = await pinnedJson<ImportedPanel>(service.panelUrl ?? '/content/island-line/panel.json');
  return { manifest, service, train, panel, launch };
}
