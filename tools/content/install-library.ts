/** Add independently verified owners without rebuilding or replacing existing families. */
import assert from 'node:assert/strict';
import {constants,cpSync,existsSync,lstatSync,mkdirSync,readFileSync,readdirSync,renameSync,symlinkSync,unlinkSync,writeFileSync} from 'node:fs';
import path from 'node:path';import {pathToFileURL} from 'node:url';
import {sha256} from './saved-inputs';import {verifyCanonicalContent} from './verify';
import type {ContentLibrary} from '../../src/content/library';
const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
const parse=(file:string)=>JSON.parse(readFileSync(file,'utf8'));
const catalogFile=(root:string)=>path.join(root,'content/catalog.json');
function owners(root:string){
 const result:Record<string,string>={};
 for(const kind of ['routes','trains'])for(const e of readdirSync(path.join(root,'content',kind),{withFileTypes:true})){
  if(!e.isDirectory()&&!e.isSymbolicLink())continue;
  assert(/^[a-z0-9][a-z0-9_-]*$/.test(e.name),'Unsafe owner identity');
  const key=kind+'/'+e.name,file=path.join(root,'content',key,'manifest.json');if(existsSync(file))result[key]=sha256(readFileSync(file));
 }
 return result;
}
function regularTree(root:string){for(const e of readdirSync(root)){const f=path.join(root,e),s=lstatSync(f);assert(!s.isSymbolicLink(),'Incoming owner must contain regular files');if(s.isDirectory())regularTree(f);else assert(s.isFile(),'Unsupported incoming file');}}
export function stageLibraryInstall(root:string,incoming:string,work:string){
 root=path.resolve(root);incoming=path.resolve(incoming);work=path.resolve(work);
 assert(root!==incoming&&!work.startsWith(root+path.sep)&&!work.startsWith(incoming+path.sep),'Install stage must be separate');assert(!existsSync(work),'Use a fresh installation work directory');
 const before=owners(root),added=owners(incoming),oldBytes=readFileSync(catalogFile(root)),incomingBytes=readFileSync(catalogFile(incoming)),old=parse(catalogFile(root)) as ContentLibrary,next=parse(catalogFile(incoming)) as ContentLibrary;
 assert(Object.keys(added).length>0,'No incoming owners');for(const key of Object.keys(added)){assert(!(key in before)&&!existsSync(path.join(root,'content',key)),'Existing owner collision '+key);regularTree(path.join(incoming,'content',key));}
 for(const kind of ['routes','trains','launches'] as const){const ids=new Set(old[kind].map(i=>i.id));for(const item of next[kind]){assert(!ids.has(item.id),'Existing catalog identity collision '+item.id);ids.add(item.id);}}
 assert(![...next.routes,...next.trains].some(item=>item.availability==='unsupported'),'Incoming library contains unsupported selections');
 verifyCanonicalContent(incoming);const stage=path.join(work,'public');mkdirSync(path.join(stage,'content/routes'),{recursive:true});mkdirSync(path.join(stage,'content/trains'));
 for(const key of Object.keys(before))symlinkSync(path.join(root,'content',key),path.join(stage,'content',key));
 for(const key of Object.keys(added))cpSync(path.join(incoming,'content',key),path.join(stage,'content',key),{recursive:true,mode:constants.COPYFILE_FICLONE});
 const merged:ContentLibrary={...old,routes:[...old.routes,...next.routes],trains:[...old.trains,...next.trains],launches:[...old.launches,...next.launches]};
 writeFileSync(catalogFile(stage),json(merged));writeFileSync(path.join(work,'original-catalog.json'),oldBytes);
 const verification=verifyCanonicalContent(stage);
 assert.deepEqual(owners(root),before,'Existing owners changed during staging');assert(readFileSync(catalogFile(root)).equals(oldBytes),'Live catalog changed during staging');assert.deepEqual(owners(incoming),added,'Incoming owners changed during staging');assert(readFileSync(catalogFile(incoming)).equals(incomingBytes),'Incoming catalog changed during staging');
 const record={schemaVersion:1,root,incoming,stage,before,added,catalogSha256:sha256(oldBytes),incomingCatalogSha256:sha256(incomingBytes),stagedCatalogSha256:sha256(readFileSync(catalogFile(stage))),verification};
 writeFileSync(path.join(work,'staging.json'),json(record));return record;
}
export function activateLibraryInstall(work:string){
 work=path.resolve(work);const r=parse(path.join(work,'staging.json'));
 const guard=()=>{assert.equal(sha256(readFileSync(catalogFile(r.root))),r.catalogSha256,'Live catalog changed; restage');assert.deepEqual(owners(r.root),r.before,'Live owners changed; restage');assert.deepEqual(owners(r.incoming),r.added,'Incoming owners changed; restage');assert.equal(sha256(readFileSync(catalogFile(r.incoming))),r.incomingCatalogSha256,'Incoming catalog changed; restage');assert.equal(sha256(readFileSync(catalogFile(r.stage))),r.stagedCatalogSha256,'Staged catalog changed');for(const[key,pin]of Object.entries(r.added)){assert.equal(sha256(readFileSync(path.join(r.stage,'content',key,'manifest.json'))),pin,'Incoming owner changed');assert(!existsSync(path.join(r.root,'content',key)),'New owner destination became occupied');}};
 guard();const verification=verifyCanonicalContent(r.stage);guard();
 const moved:string[]=[],catalog=readFileSync(catalogFile(r.stage)),temporary=path.join(r.root,'content',`.install-catalog-${process.pid}.json`);
 try{
  for(const key of Object.keys(r.added)){renameSync(path.join(r.stage,'content',key),path.join(r.root,'content',key));moved.push(key);}
  assert.equal(sha256(readFileSync(catalogFile(r.root))),r.catalogSha256,'Live catalog changed during activation');assert.deepEqual(owners(r.root),{...r.before,...r.added},'Owner inventory changed during activation');
  writeFileSync(temporary,catalog);assert.equal(sha256(readFileSync(catalogFile(r.root))),r.catalogSha256,'Live catalog changed before switch');renameSync(temporary,catalogFile(r.root));
 }catch(error){if(existsSync(temporary))unlinkSync(temporary);for(const key of moved.reverse())renameSync(path.join(r.root,'content',key),path.join(r.stage,'content',key));throw error;}
 const result={schemaVersion:1,status:'installed-local-originals',root:r.root,addedOwners:Object.keys(r.added),previousCatalog:path.join(work,'original-catalog.json'),catalogSha256:sha256(catalog),preservedOwnerHashes:r.before,verification};writeFileSync(path.join(work,'activation.json'),json(result));return result;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const[command,a,b,c]=process.argv.slice(2);if(command==='stage'){assert(a&&b&&c,'Use stage <live-public> <incoming-public> <new-work>');console.log(JSON.stringify(stageLibraryInstall(a,b,c)));}else if(command==='activate'){assert(a,'Use activate <work>');console.log(JSON.stringify(activateLibraryInstall(a)));}else throw Error('Use stage|activate');}
