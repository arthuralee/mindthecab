import {it,expect} from 'vitest';
import {mkdtempSync,cpSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {sha256} from '../tools/content/saved-inputs';
import {cloneSavedRoute,candidateJson as json} from '../tools/remaster/savedRouteCandidate';
import {extendSavedRouteVariants} from '../tools/remaster/extendSavedRouteVariants';
import {stageRouteSibling} from '../tools/remaster/route-sibling';
function setup(changedMesh=false){
 const work=mkdtempSync(path.join(tmpdir(),'saved-route-variants-')),root=path.join(work,'public');cpSync(path.resolve('fixtures/development'),root,{recursive:true});
 const manifestFile=path.join(root,'content/routes/harbour-test/manifest.json'),manifest=JSON.parse(readFileSync(manifestFile,'utf8')),first=manifest.variants['harbour-test'],service=JSON.parse(readFileSync(path.join(root,first.serviceUrl),'utf8'));
 service.id='harbour-late';service.route.id=service.id;service.scenario.id=service.id;service.scenario.routeId=service.id;service.serviceStops.forEach((s:any)=>{s.arrivalSeconds+=20;s.departureSeconds+=20;});
 const put=(url:string,b:Buffer)=>{writeFileSync(path.join(root,url),b);manifest.files.push({url,bytes:b.length,sha256:sha256(b)});};
 if(changedMesh){const mesh=JSON.parse(readFileSync(path.join(root,service.assets.track.url),'utf8'));mesh.materials[0].pbrMetallicRoughness.baseColorFactor=[.2,.3,.4,1];service.assets.track.url='/content/routes/harbour-test/other-track.gltf';const bytes=json(mesh);service.assets.track.bytes=bytes.length;put(service.assets.track.url,bytes);}
 const serviceUrl='/content/routes/harbour-test/late-service.json';put(serviceUrl,json(service));manifest.variants['harbour-late']={...first,id:service.id,title:'Late departure',serviceUrl};writeFileSync(manifestFile,json(manifest));
 const catalogFile=path.join(root,'content/catalog.json'),catalog=JSON.parse(readFileSync(catalogFile,'utf8')),route=catalog.routes.find((r:any)=>r.id==='harbour-test'),launch=catalog.launches.find((r:any)=>r.routeId==='harbour-test');catalog.routes.push({...route,id:'harbour-late',title:'Late departure'});catalog.launches.push({...launch,id:'harbour-late-launch',routeId:'harbour-late'});writeFileSync(catalogFile,json(catalog));
 const sourceManifestSha256=sha256(readFileSync(manifestFile)),base=path.join(work,'base'),clone=cloneSavedRoute(root,base,{sourceFamily:'harbour-test',sourceVariant:'harbour-test',sourceManifestSha256,targetFamily:'harbour-fidelity',targetVariant:'harbour-fidelity',title:'Harbour fidelity',description:'Appearance only',catalog:{}});
 const plan={sourceFamily:'harbour-test',sourceManifestSha256,basisSourceVariant:'harbour-test',candidateManifestSha256:clone.record.manifestSha256,publicationParentManifestSha256:clone.record.manifestSha256,title:'Harbour fidelity',description:'Carry exact saved appearance across matching source assets.',requiredSharedAssetIds:['track'],cabBrightnessFloor:.6,catalog:{launchIdSuffix:'-fidelity',launchTitleSuffix:' · Fidelity'},sourceReview:{userEvidence:'Extend the accepted treatment'},variants:[{sourceId:'harbour-test',id:'harbour-fidelity',title:'First service'},{sourceId:'harbour-late',id:'harbour-late-fidelity',title:'Late service'}]},planFile=path.join(work,'plan.json');writeFileSync(planFile,json(plan));return{work,root,base,planFile,service};
}
it('shares saved geometry while preserving each service timetable and stageable owner closure',()=>{
 const s=setup();try{const result=extendSavedRouteVariants(s.root,s.base,s.planFile,path.join(s.work,'result')),m=JSON.parse(readFileSync(path.join(result.candidate,'public/content/routes/harbour-fidelity/manifest.json'),'utf8')),late=JSON.parse(readFileSync(path.join(result.candidate,'public',m.variants['harbour-late-fidelity'].serviceUrl),'utf8'));
  expect(late.serviceStops).toEqual(s.service.serviceStops);expect(late.placements).toEqual(s.service.placements);expect(late.scenario.routeId).toBe('harbour-late-fidelity');expect(result.variants).toBe(2);expect(stageRouteSibling(result.candidate,path.join(s.work,'stage'),s.root)).toBeTruthy();
 }finally{rmSync(s.work,{recursive:true,force:true});}
});
it('rejects a required geometry binding whose native identity matches but saved bytes differ',()=>{
 const s=setup(true);try{expect(()=>extendSavedRouteVariants(s.root,s.base,s.planFile,path.join(s.work,'result'))).toThrow('Required station input differs');}finally{rmSync(s.work,{recursive:true,force:true});}
});
