import { validateLaunchItems, type ContentLibrary, type LibraryItem, type LibraryLaunch } from '../../src/content/library';

export interface BulkCatalogEntries {
  routes: LibraryItem[];
  trains: LibraryItem[];
  launches: LibraryLaunch[];
}
/** Replace the published bulk inventory while retaining prepared demos and remasters. */
export function mergeBulkCatalog(existing: ContentLibrary, bulk: BulkCatalogEntries, incremental = false): ContentLibrary {
  // Validate every advertised combination before touching the saved library.
  const candidate: ContentLibrary = { schemaVersion: 1, defaultLaunchId: '', ...bulk };
  for (const launch of bulk.launches) {
    validateLaunchItems(candidate, launch);
    if (!/^\/content\/[a-z0-9/_-]+\/manifest\.json$/.test(launch.manifestUrl)) throw Error('Invalid library manifest URL');
  }
  const incomingRouteIds=new Set(bulk.routes.map(item=>item.id)),incomingTrainIds=new Set(bulk.trains.map(item=>item.id));
  const blockedTrainIds=new Set(bulk.trains.filter(item=>item.availability==='unsupported').map(item=>item.id));
  const inScope=(launch:LibraryLaunch)=>!incremental||incomingRouteIds.has(launch.routeId)||blockedTrainIds.has(launch.trainId);
  const previousBulkLaunches = existing.launches.filter(launch => launch.id.startsWith('bulk-')&&inScope(launch));
  const previousBulkIds = new Set(previousBulkLaunches.flatMap(launch => [launch.routeId, launch.trainId]));
  const mergeItems = (old: LibraryItem[], incoming: LibraryItem[]) => {
    const sources = new Set(incoming.map(item => item.sourcePath.replace(/\\/g, '/').replace(/\/$/, '')));
    const retained = old.filter(item => (incremental||!item.id.startsWith('bulk-')) && (!previousBulkIds.has(item.id)||item.edition==='remastered'||!!item.remasterOfTrainIds?.length||incremental&&!(incomingRouteIds.has(item.id)||incomingTrainIds.has(item.id))) && !(item.availability === 'unsupported' && [...sources].some(source => source === item.sourcePath.replace(/\\/g, '/').replace(/\/$/, '') || source.startsWith(item.sourcePath.replace(/\\/g, '/').replace(/\/$/, '') + '/'))));
    const items = new Map(retained.map(item => [item.id, item]));
    for (const item of incoming) items.set(item.id, item);
    return [...items.values()];
  };
  const incomingIds = new Set(bulk.launches.map(launch => launch.id));
  const launches = [...existing.launches.filter(launch => !(launch.id.startsWith('bulk-')&&inScope(launch)) && !incomingIds.has(launch.id)), ...bulk.launches];
  return { schemaVersion: 1, defaultLaunchId: launches.some(launch => launch.id === existing.defaultLaunchId) ? existing.defaultLaunchId : launches[0]?.id ?? '', routes: mergeItems(existing.routes, bulk.routes), trains: mergeItems(existing.trains, bulk.trains), launches };
}
