/** Authored, explicitly approved retirement; never inferred from names or suffixes. */
import type {ContentLibrary} from '../../src/content/library';

export const PICCADILLY_ROUTE_SELECTION = {
 date: '2026-11-28',
 userEvidence: 'yea lets get rid of them. i still see two versions in prod',
 retainedFamilyId: 'piccadilly-line-fidelity-pilot',
 retiredFamilyIds: ['piccadilly-line', 'piccadilly-line-remastered'],
 retainedRouteIds: [
  'route-271185886551b137-remastered-fidelity-pilot',
  'route-9b87780711d458fa-remastered-fidelity-pilot',
  'route-a368af6e90c8a22e-remastered-fidelity-pilot',
 ],
 retiredRouteIds: [
  'route-271185886551b137', 'route-9b87780711d458fa', 'route-a368af6e90c8a22e',
  'route-271185886551b137-remastered', 'route-9b87780711d458fa-remastered', 'route-a368af6e90c8a22e-remastered',
 ],
};

export function applyPiccadillyRouteSelection(input: ContentLibrary): ContentLibrary {
 const p=PICCADILLY_ROUTE_SELECTION, retained=new Set(p.retainedRouteIds), retired=new Set(p.retiredRouteIds);
 // Source-only authoring libraries remain usable. Once a replacement is offered,
 // require every accepted service before removing any preceding offering.
 if(!input.launches.some(l=>retained.has(l.routeId)))return input;
 for(const id of retained)if(!input.routes.some(r=>r.id===id&&r.familyId===p.retainedFamilyId&&r.availability!=='unsupported')||!input.launches.some(l=>l.routeId===id&&l.routeFamilyId===p.retainedFamilyId))throw Error('Piccadilly retirement requires all three accepted services');
 const routes=input.routes.filter(r=>!retired.has(r.id)),launches=input.launches.filter(l=>!retired.has(l.routeId));
 const fallback=launches.find(l=>l.routeId===p.retainedRouteIds[0])!;
 const versions=input.packageVersions ? {...input.packageVersions,routes:{...input.packageVersions.routes}} : undefined;
 for(const family of p.retiredFamilyIds){
  if(routes.some(r=>r.familyId===family)||launches.some(l=>l.routeFamilyId===family))throw Error('Unreviewed retained Piccadilly family member');
  if(versions)delete versions.routes[family];
 }
 return {...input,routes,launches,defaultLaunchId:launches.some(l=>l.id===input.defaultLaunchId)?input.defaultLaunchId:fallback.id,...(versions?{packageVersions:versions}:{})};
}
