import {it,expect} from 'vitest';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import type {ContentLibrary} from '../src/content/library';
import {PICCADILLY_ROUTE_SELECTION as p,applyPiccadillyRouteSelection} from '../tools/content/piccadillyRouteSelection';
import {routeRetirementCatalog,retireRemoteRoutes} from '../tools/content/retire-routes';
import {mergeCatalog} from '../tools/hosting/publisherCatalog';
function fixture():ContentLibrary{
 const rows=[...p.retiredRouteIds.map((id,i)=>({id,familyId:p.retiredFamilyIds[i<3?0:1]})),...p.retainedRouteIds.map(id=>({id,familyId:p.retainedFamilyId})),{id:'unrelated',familyId:'other'}];
 const routes=rows.map(r=>({...r,title:r.id,sourcePath:r.id,availability:'supported' as const,manifestUrl:`/content/routes/${r.familyId}/manifest.json`}));
 const launches=routes.map(r=>({id:'launch-'+r.id,title:r.title,routeId:r.id,routeFamilyId:r.familyId,trainId:'train',trainFamilyId:'train',manifestUrl:r.manifestUrl,routeManifestUrl:r.manifestUrl,trainManifestUrl:'/content/trains/train/manifest.json',description:'preserve'}));
 return{schemaVersion:1,defaultLaunchId:launches.at(-1)!.id,routes,launches,trains:[{id:'train',familyId:'train',title:'Train',availability:'supported',sourcePath:'train'}],packageVersions:{routes:Object.fromEntries([...p.retiredFamilyIds,p.retainedFamilyId,'other'].map(f=>[f,'unchanged-'+f])),trains:{train:'unchanged-train'}}};
}
it('retires only six old offerings and version pointers while preserving every retained row and train',()=>{
 const c=fixture(),before=structuredClone(c),n=routeRetirementCatalog(c);expect(n.routes.map(r=>r.id)).toEqual([...p.retainedRouteIds,'unrelated']);expect(n.launches).toEqual(c.launches.slice(6));expect(n.defaultLaunchId).toBe(c.defaultLaunchId);expect(n.trains).toEqual(c.trains);expect(n.packageVersions?.routes).toEqual({[p.retainedFamilyId]:'unchanged-'+p.retainedFamilyId,other:'unchanged-other'});expect(c).toEqual(before);expect(applyPiccadillyRouteSelection(n)).toEqual(n);
});
it('keeps source-only authoring intact and fails closed on an incomplete accepted replacement',()=>{
 const c=fixture();c.launches=c.launches.slice(0,6);expect(applyPiccadillyRouteSelection(c)).toBe(c);c.launches.push(fixture().launches[6]);expect(()=>applyPiccadillyRouteSelection(c)).toThrow('all three');
});
it('moves a retired default to the accepted peak service and strips stale targeted publications',()=>{
 const c=fixture();c.defaultLaunchId=c.launches[0].id;expect(applyPiccadillyRouteSelection(c).defaultLaunchId).toBe('launch-'+p.retainedRouteIds[0]);
 const n=routeRetirementCatalog(c),merged=mergeCatalog(n,{routes:c.routes.slice(0,1),trains:c.trains,launches:c.launches.slice(0,1)},c,false);expect(applyPiccadillyRouteSelection(merged)).toEqual(n);
});
it('rejects an unfamiliar variant instead of hiding it or leaving an ambiguous old group',()=>{
 const c=fixture();delete c.packageVersions;c.routes.push({...c.routes[0],id:'unreviewed-service'});expect(()=>applyPiccadillyRouteSelection(c)).toThrow('Unreviewed retained');
});
it('uses conditional remote writes, exact readback and rejects concurrent catalog changes',async()=>{
 const root=mkdtempSync(path.join(tmpdir(),'route-selection-'));try{
 let bytes=Buffer.from(JSON.stringify(fixture())),etag='before';
 const remote={readCatalog:async()=>({bytes,etag}),putCatalog:async(next:Uint8Array,expected:string|null)=>{if(expected!==etag)throw Error('conflict');bytes=Buffer.from(next);etag='after';}};
 expect((await retireRemoteRoutes(remote,path.join(root,'success'))).launches).toBe(4);expect(JSON.parse(bytes.toString()).routes).toHaveLength(4);
 bytes=Buffer.from(JSON.stringify(fixture()));const stale={...remote,readCatalog:async()=>({bytes,etag:'stale'})};await expect(retireRemoteRoutes(stale,path.join(root,'conflict'))).rejects.toThrow('conflict');
 }finally{rmSync(root,{recursive:true,force:true});}
});
