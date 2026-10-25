/** Prepared services can be verified releases or explicitly experimental imports. */
export interface LibraryItem {
  id: string;
  manifestUrl?: string;
  familyId?: string;
  familyTitle?: string;
  baseFamilyId?: string;
  edition?: "original" | "remastered";
  title: string;
  availability: "supported" | "experimental" | "unsupported";
  reason?: string;
  sourcePath: string;
  presentation?: {
    theme?: "island" | "tsuen" | "nyc";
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
  defaultLaunchId: string;
  routes: LibraryItem[];
  trains: LibraryItem[];
  launches: LibraryLaunch[];
}
export const CONTENT_LIBRARY_URL = "/content/catalog.json";
export function resolveLibraryLaunch(catalog: ContentLibrary, id: string): LibraryLaunch {
  if (catalog.schemaVersion !== 1) throw new Error("Unsupported content library version; rebuild the content library.");
  const launch = catalog.launches.find((entry) => entry.id === id);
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
