import type {ContentLibrary, LibraryItem, LibraryLaunch} from '../content/library';
import {displayName} from './displayNames';
export const itemFamily = (item: LibraryItem) => item.familyId ?? item.id;
export const itemBaseFamily = (item: LibraryItem) => item.baseFamilyId ?? itemFamily(item);
export const itemEdition = (item: LibraryItem) => item.edition ?? (item.id.includes('remastered') ? 'remastered' : 'original');
export interface LibraryFamily {id: string; title: string; items: LibraryItem[]}
/** Legacy service links may select the same route/configuration after consolidation. */
export function libraryTrainChoices(catalog:ContentLibrary,routeId:string):LibraryLaunch[] {
 const seen=new Set<string>();
 return catalog.launches.filter(launch=>{
  if(launch.routeId!==routeId||seen.has(launch.trainId))return false;
  seen.add(launch.trainId);return true;
 });
}
export function libraryFamilies(items: LibraryItem[], preferredItemId?: string): LibraryFamily[] {
 const groups = new Map<string, LibraryFamily>();
 for (const item of items) {
  const id = itemBaseFamily(item);
  const group = groups.get(id) ?? {id, title: displayName(item.familyTitle ?? item.title.split(' · ')[0]), items: []};
  group.items.push(item); groups.set(id, group);
 }
 const families = [...groups.values()];
 const preferredIndex = families.findIndex(family => family.items.some(item => item.id === preferredItemId));
 if (preferredIndex > 0) families.unshift(...families.splice(preferredIndex, 1));
 return families;
}
/** Keep the exact configuration, then its train family, whenever a route changes. */
export function selectLibraryRoute(catalog: ContentLibrary, routeIds: string[], previous?: LibraryLaunch): LibraryLaunch | undefined {
 const choices = catalog.launches.filter(launch => routeIds.includes(launch.routeId));
 const previousTrain = catalog.trains.find(train => train.id === previous?.trainId);
 return choices.find(launch => launch.id === previous?.id)
  ?? choices.find(launch => launch.routeId === previous?.routeId && launch.trainId === previous?.trainId)
  ?? choices.find(launch => launch.trainId === previous?.trainId)
  ?? choices.find(launch => previousTrain && itemFamily(catalog.trains.find(train => train.id === launch.trainId)!) === itemFamily(previousTrain))
  ?? choices.find(launch => launch.id === catalog.defaultLaunchId) ?? choices[0];
}
