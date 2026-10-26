import type {ContentLibrary, LibraryItem} from '../../src/content/library';

export interface SelectedCatalog {launches: ContentLibrary['launches']; routes: LibraryItem[]; trains: LibraryItem[]}
/** Targeted updates retain unrelated remote listings. --all is the explicit replacement operation. */
export function mergeCatalog(remote: ContentLibrary | null, selected: SelectedCatalog, local: ContentLibrary, all: boolean): ContentLibrary {
  if (all || !remote) return {...local, routes: selected.routes, trains: selected.trains, launches: selected.launches,
    defaultLaunchId: selected.launches.some(item => item.id === local.defaultLaunchId) ? local.defaultLaunchId : selected.launches[0].id};
  const merge = <T extends {id: string}>(old: T[], update: T[]) => [...old.filter(item => !update.some(next => next.id === item.id)), ...update];
  return {...remote, routes: merge(remote.routes, selected.routes), trains: merge(remote.trains, selected.trains), launches: merge(remote.launches, selected.launches),
    defaultLaunchId: remote.defaultLaunchId};
}
/** A family pointer update affects every retained launch using that family, not only selected launches. */
export function assertRetainedFamilyVariants(target: ContentLibrary, changed: {kind: 'routes' | 'trains'; family: string; variants: string[]}[]) {
  for (const owner of changed) {
    const ids = new Set(owner.variants);
    for (const launch of target.launches) {
      const family = owner.kind === 'routes' ? launch.routeFamilyId : launch.trainFamilyId;
      const id = owner.kind === 'routes' ? launch.routeId : launch.trainId;
      if (family === owner.family && !ids.has(id)) throw Error(`Updated ${owner.kind} family ${owner.family} omits retained launch ${launch.id} variant ${id}`);
    }
  }
}
