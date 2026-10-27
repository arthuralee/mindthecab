/** Retire player selections while retaining exact saved owners for source-bound remastering. */
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,cpSync,symlinkSync,readdirSync,existsSync,renameSync,constants} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {applyFServiceSelection,F_SERVICE_SELECTION as policy,isRetiredFRoute} from './fServiceSelection';
import {verifyCanonicalContent} from './verify';
import type {ContentLibrary} from '../../src/content/library';
const root=path.resolve('public'),catalogFile=path.join(root,'content/catalog.json'),before=readFileSync(catalogFile),catalog=JSON.parse(before.toString()) as ContentLibrary;
const next=applyFServiceSelection(catalog);
const originalOwner=path.join(root,'content/routes/nyc-f');
const retireOriginal=existsSync(originalOwner)&&!next.routes.some(route=>route.familyId==='nyc-f')&&next.routes.some(route=>route.familyId==='nyc-f-remastered');
if(next===catalog&&!retireOriginal){console.log('F service selection already simplified.');process.exit(0);}
const sha=(b:Buffer)=>createHash('sha256').update(b).digest('hex'),json=(v:unknown)=>JSON.stringify(v,null,2)+'\n';
const hashes=()=>new Map(['routes','trains'].flatMap(kind=>readdirSync(path.join(root,'content',kind),{withFileTypes:true}).filter(entry=>entry.isDirectory()).map(({name:id})=>{const file=`content/${kind}/${id}/manifest.json`;return[file,sha(readFileSync(path.join(root,file)))] as const;})));
const snapshot=hashes(),archive=path.resolve(policy.archivePublicRoot),parent=path.dirname(archive);
mkdirSync(parent,{recursive:true});
const work=mkdtempSync(path.join(parent,'selection-')),stage=path.join(work,'public');
writeFileSync(path.join(work,'previous-catalog.json'),before);
if(!existsSync(archive)){
 mkdirSync(path.join(archive,'content/routes'),{recursive:true});
 writeFileSync(path.join(archive,'content/catalog.json'),before);
 for(const family of ['nyc-f','nyc-f-remastered']){
  cpSync(path.join(root,'content/routes',family),path.join(archive,'content/routes',family),{recursive:true,mode:constants.COPYFILE_FICLONE});
  const manifest=JSON.parse(readFileSync(path.join(archive,'content/routes',family,'manifest.json'),'utf8'));
  for(const pin of manifest.files){const b=readFileSync(path.join(archive,pin.url));assert.equal(sha(b),pin.sha256,'Changed archive pin '+pin.url);assert.equal(b.length,pin.bytes);}
 }
}
mkdirSync(path.join(stage,'content/routes'),{recursive:true});
symlinkSync(path.join(root,'content/trains'),path.join(stage,'content/trains'));
for(const entry of readdirSync(path.join(root,'content/routes'),{withFileTypes:true}))if(entry.isDirectory()&&!(retireOriginal&&entry.name==='nyc-f'))symlinkSync(path.join(root,'content/routes',entry.name),path.join(stage,'content/routes',entry.name));
writeFileSync(path.join(stage,'content/catalog.json'),json(next));
const fRoutes=next.routes.filter(route=>route.baseFamilyId==='nyc-f');
assert.equal(fRoutes.length,12,'Unexpected F inventory; inspect before activation');
assert(fRoutes.every(route=>route.edition==='remastered'));
for(const route of fRoutes){assert(!isRetiredFRoute(route.id));assert(catalog.launches.some(launch=>launch.routeId===route.id));}
assert.deepEqual(next.trains,catalog.trains);
assert.deepEqual(next.routes,catalog.routes.filter(route=>!isRetiredFRoute(route.id)));
assert.deepEqual(next.launches,catalog.launches.filter(launch=>!isRetiredFRoute(launch.routeId)));
const verification=verifyCanonicalContent(stage);
assert(readFileSync(catalogFile).equals(before),'Live catalog changed; restage against current content');
assert.deepEqual(hashes(),snapshot,'Live owners changed; restage against current content');
const temporary=catalogFile+'.f-selection.tmp',retiredOriginalOwner=path.join(work,'retired-original-owner');
writeFileSync(temporary,json(next));renameSync(temporary,catalogFile);
try{if(retireOriginal)renameSync(originalOwner,retiredOriginalOwner);}catch(error){writeFileSync(temporary,before);renameSync(temporary,catalogFile);throw error;}
const report={date:'2026-10-26',archive,previousCatalog:path.join(work,'previous-catalog.json'),retiredOriginalOwner:retireOriginal?retiredOriginalOwner:undefined,retainedFVariants:fRoutes.map(route=>route.id),retiredRouteIds:catalog.routes.filter(route=>isRetiredFRoute(route.id)).map(route=>route.id),retiredLaunchIds:catalog.launches.filter(launch=>isRetiredFRoute(launch.routeId)).map(launch=>launch.id),verification,userEvidence:policy.userEvidence,notes:'The original F owner is privately archived. Remastered owner bytes, recordings, retained train pairings and other catalog entries are unchanged.'};
writeFileSync(path.join(work,'activation.json'),json(report));
console.log(json({work,retainedFVariants:fRoutes.length,retiredRoutes:report.retiredRouteIds.length,retiredLaunches:report.retiredLaunchIds.length,verification}));
