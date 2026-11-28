import {activateOwners} from '../content/activate-owners';
/** Publish authored catalog labels without rebuilding or uploading package assets. */
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync,symlinkSync} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import type {ContentLibrary} from '../../src/content/library';
import {applyLibraryMetadata, type LibraryMetadata} from '../content/libraryMetadata';
import {verifyCanonicalContent} from '../content/verify';
import {createR2Client,S3Remote} from './s3Remote';
import type {PublisherRemote} from './publishCore';

const json=(value:unknown)=>Buffer.from(JSON.stringify(value,null,2)+'\n');
const sha=(value:Uint8Array)=>createHash('sha256').update(value).digest('hex');
/** Labels may change; identities, source paths, services, pins and version pointers may not. */
export function assertMetadataOnly(before:ContentLibrary,next:ContentLibrary) {
 const strip=(catalog:ContentLibrary)=>({...catalog,
  routes:catalog.routes.map(item=>({...item,title:undefined,familyTitle:undefined,presentation:{...item.presentation,city:undefined,theme:undefined,shortenedForTesting:undefined}})),
  trains:catalog.trains.map(item=>({...item,title:undefined,familyTitle:undefined,presentation:{...item.presentation,city:undefined,theme:undefined,shortenedForTesting:undefined}})),
  launches:catalog.launches.map(item=>({...item,title:undefined})),
 });
 assert.deepEqual(strip(next),strip(before),'Catalog update changes non-label content');
}
function evidence(root:string,before:Uint8Array,next:Uint8Array) {
 if(existsSync(root))throw Error('Use a fresh evidence directory');
 mkdirSync(root,{recursive:true});writeFileSync(path.join(root,'catalog-before.json'),before);writeFileSync(path.join(root,'catalog-next.json'),next);
}
export async function publishRemoteMetadata(remote:Pick<PublisherRemote,'readCatalog'|'putCatalog'>,root:string,metadata?:LibraryMetadata) {
 const before=await remote.readCatalog();if(!before.bytes||!before.etag)throw Error('Remote catalog is required for a metadata-only update');
 const catalog=JSON.parse(Buffer.from(before.bytes).toString()) as ContentLibrary,next=applyLibraryMetadata(catalog,metadata);assertMetadataOnly(catalog,next);
 const bytes=json(next);evidence(root,before.bytes,bytes);
 if(!Buffer.from(before.bytes).equals(bytes))await remote.putCatalog(bytes,before.etag);
 const active=await remote.readCatalog();if(!active.bytes||sha(active.bytes)!==sha(bytes))throw Error('Activated catalog differs from authored metadata');
 const report={beforeSha256:sha(before.bytes),catalogSha256:sha(bytes),previousEtag:before.etag,packageVersionsUnchanged:true,defaultUnchanged:true,routes:next.routes.length,trains:next.trains.length,launches:next.launches.length};
 writeFileSync(path.join(root,'verification.json'),json(report));return report;
}
export function publishLocalMetadata(publicRoot:string,root:string,metadata?:LibraryMetadata) {
 const file=path.join(publicRoot,'content/catalog.json'),before=readFileSync(file),catalog=JSON.parse(before.toString()) as ContentLibrary;
 const next=applyLibraryMetadata(catalog,metadata),bytes=json(next);assertMetadataOnly(catalog,next);evidence(root,before,bytes);
 const owners=()=>new Map(['routes','trains'].flatMap(kind=>readdirSync(path.join(publicRoot,'content',kind),{withFileTypes:true}).filter(e=>e.isDirectory()).map(e=>{const url=path.join('content',kind,e.name,'manifest.json');return[url,sha(readFileSync(path.join(publicRoot,url)))] as const;})));
 const snapshot=owners(),stage=path.join(root,'public');mkdirSync(path.join(stage,'content'),{recursive:true});
 for(const kind of ['routes','trains'])symlinkSync(path.join(publicRoot,'content',kind),path.join(stage,'content',kind));
 writeFileSync(path.join(stage,'content/catalog.json'),bytes);const verification=verifyCanonicalContent(stage);
 const guard=()=>{
  assert(readFileSync(file).equals(before),'Local catalog changed; reconcile before publication');
  assert.deepEqual(owners(),snapshot,'Local owners changed; reconcile before publication');
 };
 activateOwners({root:publicRoot,stage,backup:path.join(root,'activation-backup'),guard,changes:[]});
 const report={beforeSha256:sha(before),catalogSha256:sha(bytes),ownerBytesUnchanged:true,verification};writeFileSync(path.join(root,'verification.json'),json(report));return report;
}
async function main() {
 const [mode,first,second]=process.argv.slice(2);
 if(mode==='local'&&first&&second){console.log(JSON.stringify(publishLocalMetadata(path.resolve(first),path.resolve(second))));return;}
 if(mode==='remote'&&first&&!second){
  const endpoint=process.env.R2_ENDPOINT,bucket=process.env.R2_BUCKET;
  if(!endpoint||!/^https:\/\/[a-z0-9-]+\.r2\.cloudflarestorage\.com$/.test(endpoint)||!bucket||!process.env.AWS_ACCESS_KEY_ID||!process.env.AWS_SECRET_ACCESS_KEY)throw Error('Set the configured private R2 environment');
  const client=createR2Client(endpoint,{accessKeyId:process.env.AWS_ACCESS_KEY_ID,secretAccessKey:process.env.AWS_SECRET_ACCESS_KEY});
  try{console.log(JSON.stringify(await publishRemoteMetadata(new S3Remote(client,bucket),path.resolve(first))));}finally{client.destroy();}return;
 }
 throw Error('Use local <public-root> <new-evidence-directory> or remote <new-evidence-directory>');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)main().catch(error=>{console.error(String(error));process.exitCode=1;});
