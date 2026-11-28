import {activateOwners} from '../content/activate-owners';
/** Apply a saved source-bound cab-lighting profile; no runtime or source import changes. */
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,cpSync,existsSync,rmSync} from 'node:fs';
import path from 'node:path';import {createHash} from 'node:crypto';import {isDeepStrictEqual} from 'node:util';import {pathToFileURL} from 'node:url';
import {validateBrightnessEvents,type BrightnessEvent} from '../../src/content/brightness';
import {liveSnapshot} from './publish';import {verifyCanonicalContent} from '../content/verify';
const sha=(b:Uint8Array|string)=>createHash('sha256').update(b).digest('hex'),json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
const profileDefault=path.resolve('reference-content/remaster/candidates/c341-photo-cab-v1/route-brightness-v1.json');
export interface CabBrightnessProfile {
 schemaVersion:1;id:string;authoredNotNative:true;source:{routeId:string;sourceFile:string;sourceSha256:string;sourceIrSha256:string;geometryEndMeters:number;stops:{id:string;name:string;positionMeters:number}[]};
 events:BrightnessEvent[];reason:string;userEvidence:string;reviewStatus:'awaiting-user-review';stations:unknown[];
}
export function repairSavedC341Brightness(root:string,options:{profileFile?:string;convertedRoot?:string}={}){
 if(path.resolve(root)===path.resolve('public'))throw Error('C341 lighting repair requires separate staging');
 const profileFile=options.profileFile??profileDefault;if(!existsSync(profileFile))return [];
 const profileBytes=readFileSync(profileFile),p=JSON.parse(profileBytes.toString()) as CabBrightnessProfile;
 if(p.schemaVersion!==1||p.authoredNotNative!==true||!p.userEvidence?.trim()||p.reviewStatus!=='awaiting-user-review')throw Error('Invalid authored lighting provenance');
 validateBrightnessEvents(p.events);if(p.events[0]?.positionMeters!==0||p.events.at(-1)?.positionMeters!==p.source.geometryEndMeters)throw Error('Lighting profile does not cover the full saved route');
 const catalog=JSON.parse(readFileSync(path.join(root,'content/catalog.json'),'utf8')),item=catalog.routes.find((r:any)=>r.id===p.source.routeId);if(!item?.manifestUrl)return [];
 const irFile=path.join(options.convertedRoot??path.resolve('reference-content/converted'),'routes',p.source.routeId,'source-ir.json'),irBytes=readFileSync(irFile),ir=JSON.parse(irBytes.toString());
 if(sha(irBytes)!==p.source.sourceIrSha256||ir.sourceSha256!==p.source.sourceSha256||(ir.operations??ir.commands).some((c:any)=>c.name==='brightness'))throw Error('Changed C341 lighting source or native cues now present');
 const file=path.join(root,item.manifestUrl),owner=JSON.parse(readFileSync(file,'utf8')),variant=owner.variants?.[p.source.routeId];if(!variant)throw Error('Missing lighting route variant');
 const prefix=path.posix.dirname(item.manifestUrl)+'/',pins=new Map<string,any>(owner.files.map((pin:any)=>[pin.url,pin]));
 const checked=(url:string)=>{const bytes=readFileSync(path.join(root,url)),pin=pins.get(url);if(!pin||pin.sha256!==sha(bytes)||pin.bytes!==bytes.length)throw Error('Changed lighting input '+url);return bytes;};
 const service=JSON.parse(checked(variant.serviceUrl).toString()),end=service.geometry.at(-1)?.startMeters+service.geometry.at(-1)?.lengthMeters;
 if(service.report?.sourceSha256!==p.source.sourceSha256||end!==p.source.geometryEndMeters||!isDeepStrictEqual(service.serviceStops.map(({id,name,positionMeters}:any)=>({id,name,positionMeters})),p.source.stops))throw Error('Lighting source coverage/stop mapping conflict');
 const profileUrl=prefix+`variants/${p.source.routeId}/cab-brightness.json`,override={id:p.id,reason:p.reason,source:{file:p.source.sourceFile,line:0}};
 if(isDeepStrictEqual(service.brightnessEvents,p.events)&&pins.get(profileUrl)?.sha256===sha(profileBytes)&&service.report.overrides?.some((o:any)=>isDeepStrictEqual(o,override)))return [];
 service.brightnessEvents=p.events;service.report.overrides=[...(service.report.overrides??[]).filter((o:any)=>o.id!==p.id),override];
 const save=(url:string,bytes:Buffer)=>{if(!url.startsWith(prefix)||path.posix.normalize(url)!==url)throw Error('Lighting write escapes owner');mkdirSync(path.dirname(path.join(root,url)),{recursive:true});writeFileSync(path.join(root,url),bytes);pins.set(url,{url,bytes:bytes.length,sha256:sha(bytes)});};
 save(variant.serviceUrl,json(service));save(profileUrl,profileBytes);variant.evidence={...variant.evidence,'cab-brightness.json':profileUrl};
 if(variant.evidence['IMPORT-REPORT.json']){const url=variant.evidence['IMPORT-REPORT.json'],report=JSON.parse(checked(url).toString());report.authoredCabBrightness={profileId:p.id,authoredNotNative:true,profileSha256:sha(profileBytes),reason:p.reason,events:p.events.length};save(url,json(report));}
 if(variant.evidence['IMPORT-REPORT.md']){const url=variant.evidence['IMPORT-REPORT.md'],text=checked(url).toString().replace(/\n## Authored C341 cab brightness\n[\s\S]*?(?=\n## |$)/,'');save(url,Buffer.from(text+'\n## Authored C341 cab brightness\n\n'+p.reason+'\n'));}
 owner.files=[...pins.values()].sort((a,b)=>a.url.localeCompare(b.url));owner.buildId=sha(json({variants:owner.variants,files:owner.files})).slice(0,24);writeFileSync(file,json(owner));return [{routeId:p.source.routeId,profileId:p.id,events:p.events.length}];
}
export function stageC341Brightness(root=path.resolve('public')){
 const snapshot=liveSnapshot(root),catalogBytes=readFileSync(path.join(root,'content/catalog.json')),catalog=JSON.parse(catalogBytes.toString()),profile=JSON.parse(readFileSync(profileDefault,'utf8')) as CabBrightnessProfile,item=catalog.routes.find((r:any)=>r.id===profile.source.routeId);
 if(!item?.manifestUrl)throw Error('Missing installed Nankang route');const family=path.posix.basename(path.posix.dirname(item.manifestUrl)),parent=path.resolve('reference-content/c341-brightness');mkdirSync(parent,{recursive:true});
 const work=mkdtempSync(path.join(parent,'stage-')),stage=path.join(work,'public');mkdirSync(path.join(stage,'content/routes'),{recursive:true});
 cpSync(path.join(root,'content/routes',family),path.join(stage,'content/routes',family),{recursive:true});writeFileSync(path.join(stage,'content/catalog.json'),json({...catalog,routes:[item],trains:[],launches:[]}));
 const repairs=repairSavedC341Brightness(stage),beforeOwner=JSON.parse(readFileSync(path.join(root,item.manifestUrl),'utf8')),afterOwner=JSON.parse(readFileSync(path.join(stage,item.manifestUrl),'utf8'));
 const old=JSON.parse(readFileSync(path.join(root,beforeOwner.variants[item.id].serviceUrl),'utf8')),next=JSON.parse(readFileSync(path.join(stage,afterOwner.variants[item.id].serviceUrl),'utf8'));
 delete old.brightnessEvents;delete next.brightnessEvents;delete old.report;delete next.report;if(!isDeepStrictEqual(old,next))throw Error('Lighting changed source operations or assets');
 const verification=verifyCanonicalContent(stage);writeFileSync(path.join(stage,'content/catalog.json'),catalogBytes);
 return {work,stage,family,snapshot,repairs,verification,activate(){
  const guard=()=>{if(!isDeepStrictEqual(liveSnapshot(root),snapshot))throw Error('Live content changed; restage C341 lighting');};
  const backup=path.join(work,'previous-owner');
  activateOwners({root,stage,backup:work,guard,catalog:false,
   changes:[{key:'routes/'+family,operation:'replace',backupName:'previous-owner'}]});
  const report={work,backup,family,repairs,verification,snapshot,activated:true};writeFileSync(path.join(work,'activation.json'),json(report));return report;
 }};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const built=stageC341Brightness();console.log(JSON.stringify(process.argv.includes('--activate')?built.activate():{work:built.work,stage:built.stage,family:built.family,repairs:built.repairs,verification:built.verification},null,2));}
