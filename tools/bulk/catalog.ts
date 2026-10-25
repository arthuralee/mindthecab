import { resolveLibraryLaunch, type ContentLibrary, type LibraryItem, type LibraryLaunch } from '../../src/content/library';

export interface BulkCatalogEntries {
  routes: LibraryItem[];
  trains: LibraryItem[];
  launches: LibraryLaunch[];
}
/** Replace the published bulk inventory while retaining prepared demos and remasters. */
export function mergeBulkCatalog(existing: ContentLibrary, bulk: BulkCatalogEntries): ContentLibrary {
  // Validate every advertised combination before touching the saved library.
  const candidate: ContentLibrary = { schemaVersion: 1, defaultLaunchId: '', ...bulk };
  for (const launch of bulk.launches) resolveLibraryLaunch(candidate, launch.id);
  const previousBulkLaunches = existing.launches.filter(launch => launch.id.startsWith('bulk-'));
  const previousBulkIds = new Set(previousBulkLaunches.flatMap(launch => [launch.routeId, launch.trainId]));
  const mergeItems = (old: LibraryItem[], incoming: LibraryItem[]) => {
    const sources = new Set(incoming.map(item => item.sourcePath.replace(/\\/g, '/').replace(/\/$/, '')));
    const retained = old.filter(item => !item.id.startsWith('bulk-') && !previousBulkIds.has(item.id) && !(item.availability === 'unsupported' && [...sources].some(source => source === item.sourcePath.replace(/\\/g, '/').replace(/\/$/, '') || source.startsWith(item.sourcePath.replace(/\\/g, '/').replace(/\/$/, '') + '/'))));
    const items = new Map(retained.map(item => [item.id, item]));
    for (const item of incoming) items.set(item.id, item);
    return [...items.values()];
  };
  const incomingIds = new Set(bulk.launches.map(launch => launch.id));
  const launches = [...existing.launches.filter(launch => !launch.id.startsWith('bulk-') && !incomingIds.has(launch.id)), ...bulk.launches];
  return { schemaVersion: 1, defaultLaunchId: launches.some(launch => launch.id === existing.defaultLaunchId) ? existing.defaultLaunchId : launches[0]?.id ?? '', routes: mergeItems(existing.routes, bulk.routes), trains: mergeItems(existing.trains, bulk.trains), launches };
}
