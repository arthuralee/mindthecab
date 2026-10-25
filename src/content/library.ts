/** Only explicitly verified route/train combinations are launchable. */
export interface LibraryItem {
  id: string;
  title: string;
  availability: "supported" | "unsupported";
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
  routeId: string;
  trainId: string;
  manifestUrl: string;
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
export const CONTENT_LIBRARY_URL = "/content/library/catalog.json";
export function resolveLibraryLaunch(catalog: ContentLibrary, id: string): LibraryLaunch {
  if (catalog.schemaVersion !== 1) throw new Error("Unsupported content library version; rebuild the content library.");
  const launch = catalog.launches.find((entry) => entry.id === id);
  if (!launch) throw new Error(`Service '${id}' is unavailable. Choose a validated service from the content library.`);
  for (const [items, key] of [[catalog.routes, launch.routeId], [catalog.trains, launch.trainId]] as const) {
    const item = items.find((entry) => entry.id === key);
    if (!item || item.availability !== "supported") throw new Error(item?.reason ?? `Missing content '${key}'; rebuild the content library.`);
  }
  if (!/^\/content\/[a-z0-9/_-]+\/manifest\.json$/.test(launch.manifestUrl)) throw new Error("Invalid library manifest URL.");
  return launch;
}
