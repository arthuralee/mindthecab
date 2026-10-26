/** Publish saved A279 bytes only. No authoring or creative generation occurs here. */
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,cpSync,existsSync,renameSync,rmSync,readdirSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {withCompatibleRemasteredTrains,type ContentLibrary} from '../../src/content/library';
import {verifyCanonicalContent} from '../content/verify';
import {family,prefix,configurations,sha,json,savedRoot} from './author';
function snapshot(root:string){const files=['/content/catalog.json'];for(const plural of ['routes','trains'])for(const id of readdirSync(path.join(root,'content',plural)).sort())files.push(`/content/${plural}/${id}/manifest.json`);return Object.fromEntries(files.map(url=>[url,sha(readFileSync(path.join(root,url)))]));}
export function publishA279(publicRoot=path.resolve('public'),saved=savedRoot,activate=false){
 const before=snapshot(publicRoot),read=(url:string)=>readFileSync(path.join(saved,url));
 const manifest=JSON.parse(read(prefix+'manifest.json').toString()),candidate=JSON.parse(read(prefix+'candidate.json').toString());
 if(manifest.id!==family||manifest.schemaVersion!==2||manifest.kind!=='train'||candidate.schemaVersion!==1||sha(readFileSync(path.join(publicRoot,'content/trains/a279/manifest.json')))!==candidate.sourceManifestSha256)throw Error('Changed source or saved A279 identity');
 if(JSON.stringify(Object.keys(manifest.variants).sort())!==JSON.stringify(Object.values(configurations).sort()))throw Error('Changed A279 variant mapping');
 const source=JSON.parse(readFileSync(path.join(publicRoot,'content/trains/a279/manifest.json'),'utf8'));
 // Integrity alone cannot establish unchanged handling/audio. Compare those
 // semantics with each exact source configuration before offering its pairings.
 for(const [sourceId,id]of Object.entries(configurations)){
  const a=source.variants[sourceId],b=manifest.variants[id],originalTrain=JSON.parse(readFileSync(path.join(publicRoot,a.trainUrl),'utf8')),nextTrain=JSON.parse(read(b.trainUrl).toString());
  nextTrain.definition.id=originalTrain.definition.id;nextTrain.definition.name=originalTrain.definition.name;assert.deepEqual(nextTrain,originalTrain,'Changed source train handling/audio');
  const originalPanel=JSON.parse(readFileSync(path.join(publicRoot,a.panelUrl),'utf8')),nextPanel=JSON.parse(read(b.panelUrl).toString());
  assert.equal(nextPanel.animatedCab.parts.length,originalPanel.animatedCab.parts.length);
  originalPanel.animatedCab.parts.forEach((p:any,i:number)=>{for(const field of ['states','rotations','state'])assert.deepEqual(nextPanel.animatedCab.parts[i][field],p[field],'Changed source instrument binding');});
  for(const [key,asset]of Object.entries(a.assets) as [string,any][]){const output= b.assets[key];assert.equal(output?.sourceSha256,asset.sourceSha256,'Changed source asset identity');if(asset.kind!=='mesh')assert.equal(sha(read(output.url)),sha(readFileSync(path.join(publicRoot,asset.url))),'Changed source recording or texture');}
 }
 const catalog=JSON.parse(readFileSync(path.join(publicRoot,'content/catalog.json'),'utf8')) as ContentLibrary;
 for(const [sourceId,id]of Object.entries(configurations)){
  const original=catalog.trains.find(t=>t.id===sourceId);if(!original)throw Error('Missing source catalog item '+sourceId);
  catalog.trains=catalog.trains.filter(t=>t.id!==id);catalog.trains.push({...original,id,title:manifest.variants[id].title,manifestUrl:prefix+'manifest.json',familyId:family,familyTitle:manifest.title,baseFamilyId:'a279',edition:'remastered',remasterOfTrainIds:[sourceId],presentation:{...original.presentation,badge:'Cab remaster',remasterNote:'Larger windscreen · dimmer cab · source handling and recordings'}});
 }
 const parent=path.resolve('reference-content/a279-publication');mkdirSync(parent,{recursive:true});const check=mkdtempSync(path.join(parent,'check-'));
 let verification;
 try{cpSync(path.join(saved,prefix),path.join(check,prefix),{recursive:true});writeFileSync(path.join(check,'content/catalog.json'),json({...catalog,routes:[],trains:catalog.trains.filter(t=>t.familyId===family),launches:[]}));verification=verifyCanonicalContent(check);}finally{rmSync(check,{recursive:true,force:true});}
 const expanded=withCompatibleRemasteredTrains(catalog),pairings=[];
 for(const [sourceId,id]of Object.entries(configurations))for(const launch of catalog.launches.filter(l=>l.trainId===sourceId)){
  const inherited=expanded.launches.find(l=>l.trainId===id&&l.routeId===launch.routeId);if(!inherited)throw Error('Lost route pairing '+launch.id);pairings.push(inherited.id);
 }
 const result={buildId:manifest.buildId,verification,pairings,reviewStatus:'awaiting-user-review',activated:false};
 if(!activate)return result;
 if(JSON.stringify(snapshot(publicRoot))!==JSON.stringify(before))throw Error('Live library changed; reconcile and verify again before activation');
 const backup=mkdtempSync(path.join(parent,'backup-')),destination=path.join(publicRoot,prefix),next=destination.replace(/\/$/,'')+'.next';
 cpSync(path.join(publicRoot,'content/catalog.json'),path.join(backup,'catalog.json'));if(existsSync(destination))cpSync(destination,path.join(backup,family),{recursive:true});
 if(existsSync(next))throw Error('Existing staged A279 activation');cpSync(path.join(saved,prefix),next,{recursive:true});
 try{if(existsSync(destination))rmSync(destination,{recursive:true});renameSync(next,destination);writeFileSync(path.join(publicRoot,'content/catalog.json'),json(catalog));}
 catch(error){rmSync(destination,{recursive:true,force:true});if(existsSync(path.join(backup,family)))cpSync(path.join(backup,family),destination,{recursive:true});cpSync(path.join(backup,'catalog.json'),path.join(publicRoot,'content/catalog.json'));throw error;}
 result.activated=true;writeFileSync(path.join(backup,'activation.json'),json({...result,before,backup}));return {...result,backup};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)console.log(JSON.stringify(publishA279(undefined,undefined,process.argv.includes('--activate')),null,2));
