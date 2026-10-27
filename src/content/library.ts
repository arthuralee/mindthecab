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
/** Derive additional pairings without replacing authored defaults or changing route data. */
export function withCompatibleRemasteredTrains(catalog: ContentLibrary): ContentLibrary {
  const launches = [...catalog.launches];
  const pairs = new Set(launches.map(launch => JSON.stringify([launch.routeId, launch.trainId])));
  for (const train of catalog.trains) {
    if (!train.remasterOfTrainIds?.length || train.availability === 'unsupported' || !train.manifestUrl) continue;
    for (const source of catalog.launches) {
      if (!train.remasterOfTrainIds.includes(source.trainId) || !source.routeManifestUrl || !source.trainManifestUrl) continue;
      const sourceTrain = catalog.trains.find(item => item.id === source.trainId);
      if (!sourceTrain || sourceTrain.availability === 'unsupported') continue;
      const pair = JSON.stringify([source.routeId, train.id]);
      if (pairs.has(pair)) continue;
      const id = compatibleLaunchId(source.routeId, train.id);
      if (launches.some(launch => launch.id === id)) throw new Error('Conflicting compatible train launch identity.');
      launches.push({ ...source, id, title: `${catalog.routes.find(route => route.id === source.routeId)?.title ?? source.routeId} · ${train.title}`,
        trainId: train.id, trainFamilyId: train.familyId, trainManifestUrl: train.manifestUrl });
      pairs.add(pair);
    }
  }
  return { ...catalog, launches };
}
export function resolveLibraryLaunch(catalog: ContentLibrary, id: string): LibraryLaunch {
  if (catalog.schemaVersion !== 1) throw new Error("Unsupported content library version; rebuild the content library.");
  const launches = withCompatibleRemasteredTrains(catalog).launches;
  // A formerly derived combination may become an authored default after a train retires.
  const launch = launches.find((entry) => entry.id === id)
    ?? launches.find(entry => compatibleLaunchId(entry.routeId, entry.trainId) === id);
  if (!launch) throw new Error(`Service '${id}' is unavailable. Choose a validated service from the content library.`);
  for (const [items, key] of [[catalog.routes, launch.routeId], [catalog.trains, launch.trainId]] as const) {
    const item = items.find((entry) => entry.id === key);
    const familyId = items === catalog.routes ? launch.routeFamilyId : launch.trainFamilyId;
    if (familyId && item?.familyId !== familyId) throw new Error("Selected variant does not match its library family.");
    if (!item || (item.availability !== "supported" && item.availability !== "experimental")) throw new Error(item?.reason ?? `Missing content '${key}'; rebuild the content library.`);
  }
  for (const url of [launch.manifestUrl, launch.routeManifestUrl, launch.trainManifestUrl].filter((url): url is string => !!url)) {
  if (!/^\/content\/[a-z0-9/_-]+\/manifest\.json$/.test(url)) throw new Error("Invalid library manifest URL.");
  }
  return launch;
}
