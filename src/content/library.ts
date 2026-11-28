/** Prepared services can be verified releases or explicitly experimental imports. */
export interface LibraryItem {
  id: string;
  manifestUrl?: string;
  familyId?: string;
  familyTitle?: string;
  baseFamilyId?: string;
  edition?: "original" | "remastered";
  /** Explicit source configurations whose route compatibility this visual remaster inherits. */
  remasterOfTrainIds?: string[];
  title: string;
  availability: "supported" | "experimental" | "unsupported";
  reason?: string;
  sourcePath: string;
  presentation?: {
    /** Authored location label; the client never infers geography from identities. */
    city?: string;
    /** True only when playable route coverage was shortened for a test checkpoint. */
    shortenedForTesting?: boolean;
    theme?: "blue" | "red" | "orange";
    previewImage?: string;
    previewCaption?: string;
    remasterNote?: string;
    badge?: string;
  };
}
export interface LibraryLaunch {
  id: string;
  title: string;
  routeFamilyId?: string;
  trainFamilyId?: string;
  routeId: string;
  trainId: string;
  manifestUrl: string;
  routeManifestUrl?: string;
  trainManifestUrl?: string;
  scenarioOverride?: import("./packages").ScenarioOverride;
  description: string;
  stops?: string[];
  distanceMeters?: number;
  durationSeconds?: number;
  notes?: string;
}
export interface ContentLibrary {
  schemaVersion: 1;
  /** Immutable uploaded folder selected for each canonical family root. Required in hosted builds. */
  packageVersions?: { routes: Record<string, string>; trains: Record<string, string> };
  defaultLaunchId: string;
  routes: LibraryItem[];
  trains: LibraryItem[];
  launches: LibraryLaunch[];
}
export const CONTENT_LIBRARY_URL = "/content/catalog.json";
export const compatibleLaunchId = (routeId: string, trainId: string) => `compatible:${encodeURIComponent(routeId)}:${encodeURIComponent(trainId)}`;
/** Prefer the published default, then a stable ID when a picker represents one pairing. */
export function preferredLaunch(a: LibraryLaunch, b: LibraryLaunch, defaultId: string): LibraryLaunch {
  if (a.id === defaultId) return a;
  if (b.id === defaultId) return b;
  return a.id < b.id ? a : b;
}
/** Derive additional pairings without replacing authored defaults or changing route data. */
export function withCompatibleRemasteredTrains(catalog: ContentLibrary): ContentLibrary {
  const launches = [...catalog.launches];
  const pairs = new Set(launches.map(launch => JSON.stringify([launch.routeId, launch.trainId])));
  for (const train of catalog.trains) {
    if (!train.remasterOfTrainIds?.length || train.availability === 'unsupported' || !train.manifestUrl) continue;
    const inherited = new Map<string, LibraryLaunch>();
    for (const source of catalog.launches) {
      if (!train.remasterOfTrainIds.includes(source.trainId) || !source.routeManifestUrl || !source.trainManifestUrl) continue;
      const sourceTrain = catalog.trains.find(item => item.id === source.trainId);
      if (!sourceTrain || sourceTrain.availability === 'unsupported') continue;
      const pair = JSON.stringify([source.routeId, train.id]);
      if (pairs.has(pair)) continue;
      const existing = inherited.get(pair);
      inherited.set(pair, existing ? preferredLaunch(existing, source, catalog.defaultLaunchId) : source);
    }
    for (const [pair, source] of inherited) {
      const id = compatibleLaunchId(source.routeId, train.id);
      if (launches.some(launch => launch.id === id)) throw new Error('Conflicting compatible train launch identity.');
      launches.push({ ...source, id, title: `${catalog.routes.find(route => route.id === source.routeId)?.title ?? source.routeId} · ${train.title}`,
        trainId: train.id, trainFamilyId: train.familyId, trainManifestUrl: train.manifestUrl });
      pairs.add(pair);
    }
  }
  return { ...catalog, launches };
}
export type PlayableLaunch = LibraryLaunch & Required<Pick<LibraryLaunch,
  'routeFamilyId' | 'trainFamilyId' | 'routeManifestUrl' | 'trainManifestUrl'>>;

export function validateLaunchItems(catalog: Pick<ContentLibrary, 'routes' | 'trains'>, launch: LibraryLaunch) {
  const route = catalog.routes.find(item => item.id === launch.routeId);
  const train = catalog.trains.find(item => item.id === launch.trainId);
  for (const [item, id] of [[route, launch.routeId], [train, launch.trainId]] as const) {
    if (!item || (item.availability !== 'supported' && item.availability !== 'experimental')) {
      throw new Error(item?.reason ?? `Missing content '${id}'; rebuild the content library.`);
    }
  }
  return {route: route!, train: train!};
}

export function resolveLibraryLaunch(catalog: ContentLibrary, id: string): PlayableLaunch {
  if (catalog.schemaVersion !== 1) throw new Error("Unsupported content library version; rebuild the content library.");
  const launch = catalog.launches.find(entry => entry.id === id)
    ?? (id.startsWith('compatible:') ? withCompatibleRemasteredTrains(catalog).launches.find(entry => entry.id === id) : undefined);
  if (!launch) throw new Error(`Service '${id}' is unavailable. Choose a validated service from the content library.`);
  const {route, train} = validateLaunchItems(catalog, launch);
  const {routeFamilyId, trainFamilyId, routeManifestUrl, trainManifestUrl} = launch;
  if (!routeFamilyId || !trainFamilyId || !routeManifestUrl || !trainManifestUrl) throw new Error('Selected service requires route and train family owners.');
  for (const [kind, item, familyId, url] of [
    ['routes', route, routeFamilyId, routeManifestUrl],
    ['trains', train, trainFamilyId, trainManifestUrl],
  ] as const) {
    if (item.familyId !== familyId) throw new Error("Selected variant does not match its library family.");
    if (!/^[a-z0-9][a-z0-9_-]*$/.test(familyId) || url !== `/content/${kind}/${familyId}/manifest.json`) throw new Error("Invalid library manifest URL.");
  }
  return {...launch, routeFamilyId, trainFamilyId, routeManifestUrl, trainManifestUrl};
}
