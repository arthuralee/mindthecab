/** Offline catalog authoring. Never import this module or its data into browser code. */
import {readFileSync} from 'node:fs';
import type {ContentLibrary, LibraryItem} from '../../src/content/library';

export interface LibraryMetadata {
 schemaVersion: 1;
 routes: Record<string, {title: string; familyTitle?: string; presentation?: Pick<NonNullable<LibraryItem['presentation']>, 'city' | 'theme' | 'shortenedForTesting'>}>;
 trains: LibraryMetadata['routes'];
}
const saved = JSON.parse(readFileSync(new URL('../../content/library-metadata.json', import.meta.url), 'utf8')) as LibraryMetadata;
/** Explicit identity-bound values override publisher defaults without interpreting source names. */
export function applyLibraryMetadata(catalog: ContentLibrary, metadata = saved): ContentLibrary {
 if (metadata.schemaVersion !== 1) throw Error('Unsupported authored library metadata');
 const update = (kind: 'routes' | 'trains') => catalog[kind].map(item => {
  const patch = metadata[kind][item.id];
  if (!patch) return item;
  if (Object.keys(patch).some(key => !['title','familyTitle','presentation'].includes(key))) throw Error('Catalog metadata cannot change package identity or operating data');
  if (!patch.title || typeof patch.title !== 'string') throw Error('Invalid authored title for '+item.id);
  if (patch.familyTitle !== undefined && typeof patch.familyTitle !== 'string') throw Error('Invalid authored family title');
  if (patch.presentation) {
   if (Object.keys(patch.presentation).some(key => !['city','theme','shortenedForTesting'].includes(key))) throw Error('Catalog metadata cannot change package presentation assets');
   if (patch.presentation.city !== undefined && typeof patch.presentation.city !== 'string') throw Error('Invalid authored city');
   if (patch.presentation.theme !== undefined && !['blue','red','orange'].includes(patch.presentation.theme)) throw Error('Unknown presentation theme');
   if (patch.presentation.shortenedForTesting !== undefined && typeof patch.presentation.shortenedForTesting !== 'boolean') throw Error('Invalid authored coverage flag');
  }
  return {...item, title: patch.title, ...(patch.familyTitle !== undefined ? {familyTitle: patch.familyTitle} : {}), ...(patch.presentation ? {presentation: {...item.presentation, ...patch.presentation}} : {})};
 });
 const routes = update('routes'), trains = update('trains');
 const byRoute = new Map(routes.map(item => [item.id,item])), byTrain = new Map(trains.map(item => [item.id,item]));
 const launches = catalog.launches.map(launch => {
  if (!metadata.routes[launch.routeId] && !metadata.trains[launch.trainId]) return launch;
  const route = byRoute.get(launch.routeId), train = byTrain.get(launch.trainId);
  return route && train ? {...launch, title: `${route.title} · ${train.title}`} : launch;
 });
 return {...catalog, routes, trains, launches};
}
