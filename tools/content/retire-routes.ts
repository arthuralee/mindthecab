import {activateOwners} from './activate-owners';
/** Withdraw approved catalog offerings, keeping saved packages and recovery evidence. */
import assert from 'node:assert/strict';
import {constants,cpSync,existsSync,mkdirSync,readFileSync,writeFileSync,symlinkSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolveLibraryLaunch,type ContentLibrary} from '../../src/content/library';
import {applyApprovedRouteRetirements} from './routeRetirements';
import {verifyCanonicalContent} from './verify';
import {createR2Client,S3Remote} from '../hosting/s3Remote';
import type {PublisherRemote} from '../hosting/publishCore';

const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
const sha=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex');
export function routeRetirementCatalog(before:ContentLibrary){
 const next=applyApprovedRouteRetirements(before);
 assert.deepEqual(next.trains,before.trains,'Route retirement cannot change train choices');
 for(const route of next.routes)assert.deepEqual(route,before.routes.find(r=>r.id===route.id),'Retained route changed');
 for(const launch of next.launches){assert.deepEqual(launch,before.launches.find(l=>l.id===launch.id),'Retained service changed');resolveLibraryLaunch(next,launch.id);}
 if(before.packageVersions){
  assert.deepEqual(next.packageVersions?.trains,before.packageVersions.trains);
  for(const[family,version]of Object.entries(next.packageVersions?.routes??{}))assert.equal(version,before.packageVersions.routes[family],'Retained package changed');
 }
 return next;
}
function save(root:string,before:Buffer,next:ContentLibrary){
 assert(!existsSync(root),'Use a fresh retirement evidence directory');mkdirSync(root,{recursive:true});
 writeFileSync(path.join(root,'catalog-before.json'),before);const bytes=json(next);writeFileSync(path.join(root,'catalog-next.json'),bytes);return bytes;
}
export function retireLocalRoutes(publicRoot:string,root:string){
 const file=path.join(publicRoot,'content/catalog.json'),beforeBytes=readFileSync(file),before=JSON.parse(beforeBytes.toString())as ContentLibrary,next=routeRetirementCatalog(before),bytes=save(root,beforeBytes,next);
 const retired=before.routes.filter(r=>!next.routes.some(n=>n.id===r.id));
 const retiredFamilies=[...new Set(retired.map(r=>r.familyId!))];
 const manifests=new Map<string,string>();
 for(const family of retiredFamilies){
  assert(!next.routes.some(r=>r.familyId===family),'Cannot archive a partially retained owner');
  assert(/^[a-z0-9][a-z0-9-]*$/.test(family),'Unsafe archive owner');
  const prefix=`/content/routes/${family}/`,source=path.join(publicRoot,prefix),archive=path.join(root,'original-public',prefix);
  const manifestBytes=readFileSync(path.join(source,'manifest.json')),manifest=JSON.parse(manifestBytes.toString());manifests.set(family,sha(manifestBytes));
  cpSync(source,archive,{recursive:true,mode:constants.COPYFILE_FICLONE});
  assert(readFileSync(path.join(archive,'manifest.json')).equals(manifestBytes),'Archive manifest changed');
  for(const pin of manifest.files){assert(pin.url.startsWith(prefix)&&path.posix.normalize(pin.url)===pin.url,'Unsafe archive pin');const b=readFileSync(path.join(root,'original-public',pin.url));assert.equal(b.length,pin.bytes);assert.equal(sha(b),pin.sha256,'Archive pin changed');}
 }
 const stage=path.join(root,'verified-public');mkdirSync(path.join(stage,'content'),{recursive:true});
 for(const kind of ['routes','trains'])symlinkSync(path.resolve(publicRoot,'content',kind),path.join(stage,'content',kind));
 writeFileSync(path.join(stage,'content/catalog.json'),bytes);const verification=verifyCanonicalContent(stage);
 const guard=()=>{
  assert(readFileSync(file).equals(beforeBytes),'Catalog changed during retirement');
  for(const[family,hash]of manifests)assert.equal(sha(readFileSync(path.join(publicRoot,'content/routes',family,'manifest.json'))),hash,'Archived owner changed');
 };
 activateOwners({root:publicRoot,stage,backup:path.join(root,'activation-backup'),guard,changes:[]});
 // Unlisted local masters remain available to source-bound authoring plans.
 const report={catalogSha256:sha(bytes),beforeSha256:sha(beforeBytes),retiredRoutes:retired.map(r=>r.id),archivedFamilies:retiredFamilies,ownerBytesUnchanged:true,verification};
 writeFileSync(path.join(root,'verification.json'),json(report));return report;
}
export async function retireRemoteRoutes(remote:Pick<PublisherRemote,'readCatalog'|'putCatalog'>,root:string){
 const before=await remote.readCatalog();assert(before.bytes&&before.etag,'Existing remote catalog required');
 const original=JSON.parse(Buffer.from(before.bytes).toString())as ContentLibrary,next=routeRetirementCatalog(original),bytes=save(root,Buffer.from(before.bytes),next);
 if(!Buffer.from(before.bytes).equals(bytes))await remote.putCatalog(bytes,before.etag);
 const active=await remote.readCatalog();assert(active.bytes&&Buffer.from(active.bytes).equals(bytes),'Retirement catalog readback mismatch');
 const report={beforeSha256:sha(before.bytes),catalogSha256:sha(bytes),retiredRoutes:original.routes.filter(r=>!next.routes.some(n=>n.id===r.id)).map(r=>r.id),launches:next.launches.length,routes:next.routes.length,trains:next.trains.length,objectsDeleted:0};
 writeFileSync(path.join(root,'verification.json'),json(report));return report;
}
async function main(){
 const[mode,first,second]=process.argv.slice(2);
 if(mode==='local'&&first&&second){console.log(JSON.stringify(retireLocalRoutes(path.resolve(first),path.resolve(second))));return;}
 if(mode==='remote'&&first&&!second){
  const endpoint=process.env.R2_ENDPOINT,bucket=process.env.R2_BUCKET;
  assert(endpoint&&/^https:\/\/[a-z0-9-]+\.r2\.cloudflarestorage\.com$/.test(endpoint)&&bucket&&process.env.AWS_ACCESS_KEY_ID&&process.env.AWS_SECRET_ACCESS_KEY,'Configured R2 environment required');
  const client=createR2Client(endpoint,{accessKeyId:process.env.AWS_ACCESS_KEY_ID,secretAccessKey:process.env.AWS_SECRET_ACCESS_KEY});
  try{console.log(JSON.stringify(await retireRemoteRoutes(new S3Remote(client,bucket),path.resolve(first))));}finally{client.destroy();}return;
 }
 throw Error('Use local <public-root> <fresh-evidence-directory> or remote <fresh-evidence-directory>');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)main().catch(e=>{console.error(String(e));process.exitCode=1;});
