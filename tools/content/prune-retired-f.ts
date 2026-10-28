/** Archive, stage and activate the approved F package selection without rebuilding content. */
import {cpSync,constants,existsSync,mkdirSync,readFileSync,readdirSync,renameSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {pruneRetiredFOwner} from './fServiceSelection';
import {verifyCanonicalContent} from './verify';
const family='nyc-f-remastered',owner='content/routes/'+family;
const sha=(bytes:Uint8Array)=>createHash('sha256').update(bytes).digest('hex');
const json=(value:unknown)=>Buffer.from(JSON.stringify(value,null,2)+'\n');
function directories(root:string,kind:string){return readdirSync(path.join(root,'content',kind),{withFileTypes:true}).filter(e=>e.isDirectory()).map(e=>e.name);}
function snapshot(root:string){return Object.fromEntries(['routes','trains'].flatMap(kind=>directories(root,kind).map(id=>{const url=`content/${kind}/${id}/manifest.json`;return[url,sha(readFileSync(path.join(root,url)))];})));}
export function stageFPackagePruning(publicRoot:string,workRoot:string){
 if(existsSync(workRoot))throw Error('Use a fresh private work directory');
 const catalog=readFileSync(path.join(publicRoot,'content/catalog.json')),owners=snapshot(publicRoot),stage=path.join(workRoot,'public'),archive=path.join(workRoot,'original-public');
 mkdirSync(path.join(stage,'content/routes'),{recursive:true});mkdirSync(path.join(stage,'content/trains'),{recursive:true});mkdirSync(path.join(archive,'content/routes'),{recursive:true});
 cpSync(path.join(publicRoot,owner),path.join(archive,owner),{recursive:true,mode:constants.COPYFILE_FICLONE});writeFileSync(path.join(archive,'content/catalog.json'),catalog);
 for(const kind of ['routes','trains'])for(const id of directories(publicRoot,kind))if(kind!=='routes'||id!==family)symlinkSync(path.join(publicRoot,'content',kind,id),path.join(stage,'content',kind,id));
 cpSync(path.join(archive,owner),path.join(stage,owner),{recursive:true,mode:constants.COPYFILE_FICLONE});writeFileSync(path.join(stage,'content/catalog.json'),catalog);
 // Verify every original pin before removing anything; the archive keeps exact originals.
 const originalVerification=verifyCanonicalContent(stage),pruning=pruneRetiredFOwner(stage,JSON.parse(catalog.toString())),verification=verifyCanonicalContent(stage);
 assert(readFileSync(path.join(publicRoot,'content/catalog.json')).equals(catalog),'Catalog changed while staging');assert.deepEqual(snapshot(publicRoot),owners,'Owners changed while staging');
 const record={publicRoot,stage,archive,owners,catalogSha256:sha(catalog),originalVerification,pruning,verification};writeFileSync(path.join(workRoot,'staging.json'),json(record));return record;
}
export function activateFPackagePruning(workRoot:string){
 const record=JSON.parse(readFileSync(path.join(workRoot,'staging.json'),'utf8')),{publicRoot,stage}=record;
 assert.equal(sha(readFileSync(path.join(publicRoot,'content/catalog.json'))),record.catalogSha256,'Catalog changed; restage');assert.deepEqual(snapshot(publicRoot),record.owners,'Owners changed; restage');
 const verification=verifyCanonicalContent(stage),manifest=readFileSync(path.join(stage,owner,'manifest.json'));
 assert.equal(sha(manifest),record.pruning.manifestSha256,'Pruned stage changed');
 const catalogFile=path.join(publicRoot,'content/catalog.json'),oldCatalog=readFileSync(catalogFile),nextCatalog=readFileSync(path.join(stage,'content/catalog.json'));
 assert.equal(sha(nextCatalog),record.nextCatalogSha256??record.catalogSha256,'Staged catalog changed');
 assert.deepEqual(snapshot(publicRoot),record.owners,'Owners changed during verification');assert.equal(sha(readFileSync(catalogFile)),record.catalogSha256,'Catalog changed during verification');
 const displaced=path.join(workRoot,'displaced-owner');renameSync(path.join(publicRoot,owner),displaced);let installed=false;
 try{renameSync(path.join(stage,owner),path.join(publicRoot,owner));installed=true;if(!oldCatalog.equals(nextCatalog)){const temporary=catalogFile+'.f-content.tmp';writeFileSync(temporary,nextCatalog);renameSync(temporary,catalogFile);}}
 catch(error){if(installed)rmSync(path.join(publicRoot,owner),{recursive:true});renameSync(displaced,path.join(publicRoot,owner));writeFileSync(catalogFile,oldCatalog);throw error;}
 // Exact old owner already saved under original-public; discard only this duplicate.
 rmSync(displaced,{recursive:true});const result={...record,verification,activated:true};writeFileSync(path.join(workRoot,'activation.json'),json(result));return result;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const[command,first,second]=process.argv.slice(2);if(command==='stage'&&first&&second)console.log(JSON.stringify(stageFPackagePruning(path.resolve(first),path.resolve(second))));else if(command==='activate'&&first&&!second)console.log(JSON.stringify(activateFPackagePruning(path.resolve(first))));else throw Error('Use stage <public-root> <fresh-private-work-root> or activate <private-work-root>');}
