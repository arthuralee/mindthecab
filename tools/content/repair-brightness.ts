/** Restore source-authored brightness metadata without reimporting route assets/operations. */
import{readFileSync,writeFileSync,readdirSync,existsSync,statSync,openSync,readSync,closeSync}from'node:fs';import path from'node:path';import{createHash}from'node:crypto';
import{sourceBrightnessEvents}from'../../src/import/brightness';
const sha=(b:Uint8Array|string)=>createHash('sha256').update(b).digest('hex'),json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
const indexes=new Map<string,{fingerprint:string;byHash:Map<string,string>}>();
function brightnessIndex(directory:string){
 const files=readdirSync(directory).sort().map(id=>path.join(directory,id,'source-ir.json')).filter(existsSync),fingerprint=JSON.stringify(files.map(file=>{const stat=statSync(file);return[file,stat.mtimeMs,stat.size];}));
 const cached=indexes.get(directory);if(cached?.fingerprint===fingerprint)return cached.byHash;
 // Generated IR keeps identity in its header. Avoid parsing every route's full
 // geometry/expression inventory just to discover that a new source is unrelated.
 const byHash=new Map<string,string>();for(const file of files){const fd=openSync(file,'r'),header=Buffer.alloc(4096);let count:number;try{count=readSync(fd,header,0,header.length,0);}finally{closeSync(fd);}const hash=/"sourceSha256"\s*:\s*"([a-f0-9]{64})"/.exec(header.toString('utf8',0,count))?.[1]??JSON.parse(readFileSync(file,'utf8')).sourceSha256;byHash.set(hash,file);}
 indexes.set(directory,{fingerprint,byHash});return byHash;
}
export function repairSavedCabBrightness(root:string,convertedRoot=path.resolve('reference-content/converted')){
 if(path.resolve(root)===path.resolve('public'))throw Error('Brightness refresh requires separate staging');
 const read=(url:string)=>JSON.parse(readFileSync(path.join(root,url),'utf8')),catalog=read('/content/catalog.json'),report:{routeId:string;events:number}[]=[];
 const irRoot=path.join(convertedRoot,'routes');if(!existsSync(irRoot))return report;
 const find=(id:string,hash:string)=>{const file=path.join(irRoot,id,'source-ir.json');if(existsSync(file)){const ir=JSON.parse(readFileSync(file,'utf8'));if(ir.sourceSha256!==hash)throw Error('Changed brightness source identity '+id);return ir;}
  const matched=brightnessIndex(irRoot).get(hash);if(!matched)return;const ir=JSON.parse(readFileSync(matched,'utf8'));if(ir.sourceSha256!==hash)throw Error('Changed brightness source index');return ir;
 };
 for(const url of new Set<string>(catalog.routes.map((r:any)=>r.manifestUrl).filter(Boolean))){
  const owner=read(url),pins=new Map<string,any>(owner.files.map((p:any)=>[p.url,p]));let changed=false;
  const pinned=(url:string)=>{const bytes=readFileSync(path.join(root,url)),pin=pins.get(url);if(!pin||pin.sha256!==sha(bytes)||pin.bytes!==bytes.length)throw Error('Changed brightness package input '+url);return bytes;};
  const save=(url:string,bytes:Buffer)=>{const pin=pins.get(url);if(!pin)throw Error('Missing brightness package pin');writeFileSync(path.join(root,url),bytes);Object.assign(pin,{sha256:sha(bytes),bytes:bytes.length});};
  for(const[id,v]of Object.entries(owner.variants??{})as[string,any][]){
   const service=JSON.parse(pinned(v.serviceUrl).toString()),hash=service.report?.sourceSha256;if(!/^[a-f0-9]{64}$/.test(hash??''))continue;
   const ir=find(id,hash);if(!ir)continue;
   const end=service.geometry.at(-1)?.startMeters+service.geometry.at(-1)?.lengthMeters;if(!Number.isFinite(end))continue;
   const events=sourceBrightnessEvents(ir.operations??ir.commands??[],end);if(!events.length||JSON.stringify(service.brightnessEvents)===JSON.stringify(events))continue;
   service.brightnessEvents=events;
   service.report.diagnostics=service.report.diagnostics.filter((d:any)=>!(d.code==='SOURCE_PRESENTATION_APPROXIMATION'&&/^brightness\b/i.test(d.message)));
   service.report.supportedCommands=[...new Set([...service.report.supportedCommands,'brightness'])];
   const reason='Source brightness values restored at exact track chainage for shared 2D cab exposure. Linear distance interpolation and a short visual fade retain a 35% readability floor. Transparent windows, lamps, digital speed and the HUD remain unaffected. This is approximate photo-cab exposure; dimensional cab/environment lighting and native night-image blending are unchanged.';
   service.report.overrides=service.report.overrides.filter((o:any)=>o.id!=='source-cab-brightness');service.report.overrides.push({id:'source-cab-brightness',reason,source:{file:ir.sourceFile,line:0}});
   save(v.serviceUrl,json(service));
   const evidence=v.evidence??{};
   if(evidence['IMPORT-REPORT.json']){const evidenceUrl=evidence['IMPORT-REPORT.json'],e=JSON.parse(pinned(evidenceUrl).toString());e.cabBrightness={sourceSha256:hash,events:events.length,reason};save(evidenceUrl,json(e));}
   if(evidence['IMPORT-REPORT.md']){const evidenceUrl=evidence['IMPORT-REPORT.md'],text=pinned(evidenceUrl).toString().replace(/\n## Source cab brightness\n[\s\S]*?(?=\n## |$)/,'');save(evidenceUrl,Buffer.from(text+'\n## Source cab brightness\n\n'+reason+'\n'));}
   report.push({routeId:id,events:events.length});changed=true;
  }
  if(changed){owner.buildId=sha(json({variants:owner.variants,files:owner.files})).slice(0,24);writeFileSync(path.join(root,url),json(owner));}
 }
 return report;
}
