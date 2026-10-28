/** Final, mechanical delivery pipeline. Authored packages remain untouched. */
import {cpSync,existsSync,mkdtempSync,readFileSync,readdirSync,realpathSync,rmSync,writeFileSync,constants} from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {buildFlacDelivery,assertFlacDelivery,resolvedNewPath} from './flac-delivery';
import {buildGeometryDelivery,GEOMETRY_DELIVERY_PROFILE} from './geometry-delivery';
import {localRead,sha256} from './saved-inputs';
import {verifyCanonicalContent} from './verify';
export interface GeometryDeliveryPolicy {schemaVersion:1;profile:typeof GEOMETRY_DELIVERY_PROFILE;routeManifestUrls:string[]}
function validatePolicy(value:any):asserts value is GeometryDeliveryPolicy {
 if(value?.schemaVersion!==1||value.profile!==GEOMETRY_DELIVERY_PROFILE||!Array.isArray(value.routeManifestUrls)||new Set(value.routeManifestUrls).size!==value.routeManifestUrls.length||value.routeManifestUrls.some((url:unknown)=>typeof url!=='string'||!/^\/content\/routes\/[a-z0-9][a-z0-9-]*\/manifest\.json$/.test(url)))throw Error('Invalid geometry delivery policy');
}
export function readGeometryDeliveryPolicy(file=path.resolve('content/geometry-delivery.json')):GeometryDeliveryPolicy {
 const value=JSON.parse(readFileSync(file,'utf8'));
 validatePolicy(value);
 return value;
}
/** Policy is offline authoring data. Only selected owners present in this publish are optimized. */
export function buildPlayableDelivery(sourceDirectory:string,destinationDirectory:string,cacheRoot:string,
 options:NonNullable<Parameters<typeof buildFlacDelivery>[3]>&{geometryPolicy?:GeometryDeliveryPolicy}={}){
 const source=realpathSync(sourceDirectory),destination=resolvedNewPath(destinationDirectory),cache=resolvedNewPath(cacheRoot);
 if(existsSync(destination)||destination===source||destination.startsWith(source+path.sep)||source.startsWith(destination+path.sep))throw Error('Playable delivery requires a new separate destination');
 if(cache===destination||cache.startsWith(destination+path.sep))throw Error('Delivery cache must be separate from output');
 const policy=options.geometryPolicy??readGeometryDeliveryPolicy();
 // Validate injected policies through the same rules without trusting content IDs as code.
 validatePolicy(policy);
 const snapshots=new Map<string,string>([['content/catalog.json',sha256(localRead(source,'content/catalog.json'))]]);
 for(const kind of ['routes','trains']){
  const folder=path.join(source,'content',kind);if(!existsSync(folder))continue;
  for(const entry of readdirSync(folder,{withFileTypes:true}))if(entry.isDirectory()&&existsSync(path.join(folder,entry.name,'manifest.json'))){const file=`content/${kind}/${entry.name}/manifest.json`;snapshots.set(file,sha256(localRead(source,file)));}
 }
 const temporary=mkdtempSync(path.join(tmpdir(),'mtr-playable-delivery-'));
 try{
  const flacRoot=path.join(temporary,'flac'),audioDelivery=buildFlacDelivery(source,flacRoot,cacheRoot,options);
  const selected=policy.routeManifestUrls.filter(url=>existsSync(path.join(flacRoot,url)));
  const geometryDelivery=selected.length?buildGeometryDelivery(flacRoot,destination,selected):null;
  if(!geometryDelivery)cpSync(flacRoot,destination,{recursive:true,mode:constants.COPYFILE_FICLONE});
  else writeFileSync(path.join(destination,'audio-delivery-build.json'),readFileSync(path.join(flacRoot,'audio-delivery-build.json')));
  assertFlacDelivery(destination);const verification=verifyCanonicalContent(destination);
  for(const [file,expected]of snapshots)if(sha256(localRead(source,file))!==expected)throw Error('Master changed during playable delivery: '+file);
  const result={profile:'playable-delivery-v1',sourceRoot:source,geometryPolicy:policy,audioDelivery,geometryDelivery:geometryDelivery?{...geometryDelivery,sourceRoot:'FLAC intermediate (ephemeral; hashes pinned by owner reports)'}:null,verification};
  writeFileSync(path.join(destination,'playable-delivery-build.json'),JSON.stringify(result,null,2)+'\n');return result;
 }finally{rmSync(temporary,{recursive:true,force:true});}
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
 const[source,destination,cache]=process.argv.slice(2);if(!source||!destination||!cache)throw Error('Use <source-public-root> <new-delivery-public-root> <cache-directory>');
 const result=buildPlayableDelivery(source,destination,cache);console.log(JSON.stringify({root:path.resolve(destination),verification:result.verification,audioBytes:result.audioDelivery.outputAudioBytes,geometry:result.geometryDelivery?.owners??[]},null,2));
}
