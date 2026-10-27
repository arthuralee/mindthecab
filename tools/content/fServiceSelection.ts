import type {ContentLibrary} from '../../src/content/library';
import {existsSync,readFileSync} from 'node:fs';
import path from 'node:path';
import {pruneFamilyOwner} from './pruneFamily';

/** Explicitly retired offerings; new or unfamiliar source services are never guessed away. */
export const F_SERVICE_SELECTION = {
 archivePublicRoot: 'reference-content/route-retirements/f-service-patterns/original-public',
 preferredRouteId: 'route-7f441a5bd6312697-remastered',
 retainedSourceIds: [
  'route-0fad1a8e1eeb3865','route-2b74c6be879f0a27','route-5a5fd7d2ec981293',
  'route-7f441a5bd6312697','route-82cf2beea50277a6','route-96172c6ca2d2e4f6',
  'route-98203a19b5f6379f','route-c07980d0822741ba','route-c2400c3ceecb7f1c',
  'route-ce31872d9861c67f','route-e3233c3b6017e9fe','route-e513211235adbee9',
 ],
 retiredSourceIds: [
  'route-08e23b193acff69f','route-0f8f247949d91887','route-15b803ca7d734ca9',
  'route-18b14fc43f9740ba','route-44639f926b6713ff','route-457626bf6d1ed2dd',
  'route-6250dbffa2b45e9a','route-6498696bf4d75347','route-72c1cb346e48d68d',
  'route-74118a87e6f9db0f','route-793a2f62ae21ba65','route-883e8a2a2dc372c2',
  'route-9416aebf8f096268','route-9dbf14225b4d76dc','route-ad7d7d422084ce43',
  'route-bd55135d17f61199','route-d15006ca78ffe1df','route-d1dd98407e81e24a',
  'route-d8f2bb03dd1b474b','route-dad13e33637bb996','route-e05c2f653054b813',
  'route-e6b442fa601b422d','route-efb5b7c773a36104','route-fe818d8d6d9661f0',
 ],
 userEvidence: 'Keep the closest existing local and express services; keep both announcement styles for all routes; keep the variant names succinct; delete the non remastered F lines.',
};
const retiredIds = new Set([
 'nyc-f','nyc-f-remastered',
 ...F_SERVICE_SELECTION.retainedSourceIds,
 ...F_SERVICE_SELECTION.retiredSourceIds.flatMap(id => [id, id+'-remastered']),
]);
const retainedIds = new Set(F_SERVICE_SELECTION.retainedSourceIds.map(id => id+'-remastered'));
export function isRetiredFRoute(id: string): boolean { return retiredIds.has(id); }
/** Published catalog policy; retired saved inputs remain privately available to authoring. */
export function applyFServiceSelection(input: ContentLibrary): ContentLibrary {
 // Legacy source-only fixtures/imports remain intact until a retained full service is playable.
 if (!input.launches.some(launch => retainedIds.has(launch.routeId) && input.routes.some(route => route.id === launch.routeId && route.availability !== 'unsupported'))) return input;
 if (!input.routes.some(route => isRetiredFRoute(route.id)) && !input.launches.some(launch => isRetiredFRoute(launch.routeId))) return input;
 const routes = input.routes.filter(route => !isRetiredFRoute(route.id));
 const launches = input.launches.filter(launch => !isRetiredFRoute(launch.routeId));
 const fallback = launches.find(launch => launch.routeId === F_SERVICE_SELECTION.preferredRouteId) ?? launches[0];
 return {...input, routes, launches, defaultLaunchId: launches.some(launch => launch.id === input.defaultLaunchId) ? input.defaultLaunchId : fallback?.id ?? ''};
}
/** Publication boundary: never ship retired records or their unreachable files. */
export function pruneRetiredFOwner(root:string,catalog:ContentLibrary) {
 const file=path.join(root,'content/routes/nyc-f-remastered/manifest.json');if(!existsSync(file))return;
 const ids=F_SERVICE_SELECTION.retainedSourceIds.map(id=>id+'-remastered');
 const offered=catalog.routes.filter(route=>route.familyId==='nyc-f-remastered').map(route=>route.id).sort();
 if(JSON.stringify(offered)!==JSON.stringify(ids.slice().sort()))throw Error('F publication requires exactly the 12 retained catalog variants');
 const manifest=JSON.parse(readFileSync(file,'utf8'));
 for(const id of Object.keys(manifest.variants))if(!retainedIds.has(id)&&!isRetiredFRoute(id))throw Error('Unreviewed F package variant '+id);
 return pruneFamilyOwner(root,'routes','nyc-f-remastered',ids,catalog);
}
