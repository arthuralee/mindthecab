import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync,renameSync,cpSync,mkdtempSync,rmSync,statSync} from 'node:fs';
import path from 'node:path';
import {verifyCanonicalContent} from './verify';
import {applyLibraryMetadata} from './libraryMetadata';
import {pathToFileURL} from 'node:url';
import {applyApprovedTrainRetirements,approvedTrainRetirements} from './trainRetirements';
import {applyApprovedRouteRetirements,pruneRetiredIslandOwner,pruneRetiredTsuenWanOwner,islandRetirementActive,ISLAND_ROUTE_RETIREMENT} from './routeRetirements';
import {repairSavedFAnnouncements} from './repair-f-announcements';
import {repairSavedPiccadillyAnnouncements} from './repair-piccadilly-announcements';
import {applySavedPiccadillyCard} from './piccadilly-card-announcements';
import {repairSavedCabBrightness} from './repair-brightness';
import {repairSavedC341Brightness} from '../c341-remaster/brightness';
import {restoreSavedTrainAudio} from './restore-train-audio';
import {pruneRetiredFOwner} from './fServiceSelection';
const hash=(b:Uint8Array|string)=>createHash('sha256').update(b).digest('hex');
const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
const read=(root:string,url:string)=>readFileSync(path.join(root,url));
export function familyIdentity(kind:'route'|'train',item:{id:string;title?:string;familyId?:string;familyTitle?:string;baseFamilyId?:string;edition?:string}) {
 // Repair the known legacy Coney Island misclassification before honoring saved metadata.
 if(kind==='route'&&item.id==='nyc-f'&&item.familyId==='island-line')return{familyId:'nyc-f',familyTitle:'NYC Subway F',baseFamilyId:'nyc-f',edition:'original'};
 if(item.familyId&&item.baseFamilyId&&item.edition)return{familyId:item.familyId,familyTitle:item.familyTitle??item.title??item.familyId,baseFamilyId:item.baseFamilyId,edition:item.edition};
 const label=`${item.id} ${item.title??''}`.toLowerCase(),edition=item.id.endsWith('-remastered')?'remastered':'original';
 let baseFamilyId:string,title:string;
 if(kind==='route') {
  if(/nyc|nyct|^nyc-f/.test(label)){baseFamilyId='nyc-f';title='NYC Subway F';}
  else if(/piccadill?y/.test(label)){baseFamilyId='piccadilly-line';title='Piccadilly Line';}
  else if(/island[ -]line/.test(label)){baseFamilyId='island-line';title='Island Line';}
  else if(/kwun tong/.test(label)){baseFamilyId='kwun-tong';title='Kwun Tong Line';}
  else if(/tsuen/.test(label)){baseFamilyId='tsuen-wan';title='Tsuen Wan Line';}
  else if(/tseung|tks lf2/.test(label)){baseFamilyId='tseung-kwan-o';title='Tseung Kwan O Line';}
  else {baseFamilyId=item.id.replace(/-remastered$/,'');title=item.title??item.id;}
 }else {
  if(/r46/.test(label)){baseFamilyId='r46';title='NYCT R46';}
  else if(/lt1973/.test(label)){baseFamilyId='lt1973';title='London Underground 1973 Stock';}
  else if(/a246/.test(label)){baseFamilyId='a246';title='MTR A246';}
  else if(/a279/.test(label)){baseFamilyId='a279';title='MTR A279–A262';}
  else if(/tseung/.test(label)){baseFamilyId='tseung-kwan-o-k-train';title='Tseung Kwan O K-Train';}
  else if(/tung/.test(label)){baseFamilyId='tung-chung-k-train';title='Tung Chung K-Train';}
  else {baseFamilyId=item.id.replace(/-remastered$/,'');title=item.title??item.id;}
 }
 return {familyId:baseFamilyId+(edition==='remastered'?'-remastered':''),familyTitle:title,baseFamilyId,edition};
}
/** Aggregate saved, pinned owners. No source conversion or creative generation occurs. Destination must be separate. */
export function aggregateFamilyContent(sourceRoot:string,destinationRoot:string,options:{overlayRoot?:string}={}) {
 if(path.resolve(sourceRoot)===path.resolve(destinationRoot))throw Error('Family aggregation requires separate staging');
 const catalog=applyLibraryMetadata(applyApprovedRouteRetirements(applyApprovedTrainRetirements(JSON.parse(read(options.overlayRoot&&existsSync(path.join(options.overlayRoot,'content/catalog.json'))?options.overlayRoot:sourceRoot,'/content/catalog.json').toString()))));
 const stats={before:{files:0,bytes:0},after:{files:0,bytes:0},routes:catalog.routes.length,trains:catalog.trains.length,launches:catalog.launches.length,families:0};
 for(const kind of ['route','train'] as const){
  const plural=kind==='route'?'routes':'trains',items=catalog[plural] as any[];
  mkdirSync(path.join(destinationRoot,'content',plural),{recursive:true});
  const owners=new Map<string,{variant:any;manifest:any;root:string}>();
  // Existing families first; flat owner updates intentionally replace only matching variants.
  for(const root of [sourceRoot,...(options.overlayRoot?[options.overlayRoot]:[])]) {
   const directory=path.join(root,'content',plural);if(!existsSync(directory))continue;
   const manifests=readdirSync(directory).sort().map(id=>`/content/${plural}/${id}/manifest.json`).filter(url=>existsSync(path.join(root,url))).map(url=>JSON.parse(read(root,url).toString()));
   for(const m of manifests.filter(m=>m.schemaVersion===2))for(const [id,v] of Object.entries(m.variants))owners.set(id,{variant:v,manifest:m,root});
   for(const m of manifests.filter(m=>m.schemaVersion===1))owners.set(m.id,{variant:m,manifest:m,root});
  }
  const groups=new Map<string,any[]>();
  for(const item of items){if(!owners.has(item.id))continue;const identity=familyIdentity(kind,item);Object.assign(item,identity);const list=groups.get(identity.familyId)??[];list.push(item);groups.set(identity.familyId,list);}
  for(const [familyId,members] of groups){
   stats.families++;const prefix=`/content/${plural}/${familyId}/`,output=new Map<string,Buffer>(),variants:any={},sources:any[]=[],sharedMemo=new Map<string,string>();
   const put=(url:string,b:Buffer)=>{output.set(url,b);return url;};
   for(const item of members.sort((a,b)=>a.id.localeCompare(b.id))){
    const owner=owners.get(item.id);if(!owner)throw Error(`Missing saved variant ${item.id}`);
    const {manifest:m}=owner,pins=new Map<string,any>(m.files.map((f:any)=>[f.url,f])),memo=new Map<string,string>(),active=new Set<string>();
    const copy=(url:string):string=>{
     const cacheKey=owner.root+'|'+url;if(sharedMemo.has(cacheKey))return sharedMemo.get(cacheKey)!;if(memo.has(url))return memo.get(url)!;
     if(active.has(url))throw Error(`Cyclic runtime dependency ${url}`);active.add(url);
     const pin=pins.get(url);if(!pin)throw Error(`Unpinned family input ${url}`);
     let bytes=read(owner.root,url);if(pin.bytes!==bytes.length||pin.sha256!==hash(bytes))throw Error(`Family input hash mismatch ${url}`);
     if(/\.(json|gltf)$/i.test(url))bytes=json(rewrite(JSON.parse(bytes.toString()),url));
     const target=prefix+'assets/'+hash(bytes)+path.posix.extname(url).toLowerCase();put(target,bytes);memo.set(url,target);sharedMemo.set(cacheKey,target);active.delete(url);return target;
    };
    const rewrite=(value:any,base?:string,key?:string):any=>{
     if(typeof value==='string'){
      if(value.startsWith('/content/'))return copy(value);
      if(key==='uri'&&base&&!value.startsWith('data:')){if(/^[a-z]+:/i.test(value))throw Error(`External URI ${value}`);return copy(path.posix.resolve(path.posix.dirname(base),value));}
      return value;
     }
     if(Array.isArray(value))return value.map(v=>rewrite(v,base));
     if(value&&typeof value==='object'){const result=Object.fromEntries(Object.entries(value).map(([k,v])=>[k,['sources','provenance'].includes(k)?v:rewrite(v,base,k)]));if(typeof result.url==='string'&&output.has(result.url)&&'sha256' in result){const b=output.get(result.url)!;result.sha256=hash(b);result.bytes=b.length;}return result;}
     return value;
    };
    const v={...owner.variant};for(const key of ['schemaVersion','kind','files','sources','referenceCommit','buildId','variants','baseFamilyId','edition'])delete v[key];
    v.id=item.id;v.title=item.title;if(!v.provenance)v.provenance={sources:m.sources??[],referenceCommit:m.referenceCommit,sourceBuildId:m.buildId};
    // Primary variant documents have stable human-readable locations; assets use content hashes.
    for(const [key,name] of [['serviceUrl','service.json'],['trainUrl','train.json'],['panelUrl','panel.json']] as const)if(v[key]){const original=v[key],asset=copy(original),target=prefix+`variants/${item.id}/${name}`;put(target,output.get(asset)!);v[key]=target;}
    for(const key of ['assets','presentation','deliveryManifestUrl','cabDeliveryManifestUrl'])if(v[key])v[key]=rewrite(v[key]);
    // Retain all pinned evidence, previews and provenance, including files not traversed at runtime.
    v.evidence={};for(const file of m.files){const basename=path.posix.basename(file.url);if(/^(IMPORT-REPORT\.(md|json)|REMASTER\.md)$/.test(basename)&&(!m.variants||file.url.includes(`/variants/${item.id}/`))){const target=prefix+`variants/${item.id}/${basename}`;const b=read(owner.root,file.url);if(hash(b)!==file.sha256||b.length!==file.bytes)throw Error(`Evidence hash mismatch ${file.url}`);put(target,b);v.evidence[basename]=target;}else if(!/^(IMPORT-REPORT\.(md|json)|REMASTER\.md)$/.test(basename))copy(file.url);}
    if(m.schemaVersion===1)for(const name of ['IMPORT-REPORT.md','IMPORT-REPORT.json','REMASTER.md']){
     const source=`/content/${plural}/${m.id}/${name}`;
     if(existsSync(path.join(owner.root,source))&&!v.evidence[name]){const target=prefix+`variants/${item.id}/${name}`;put(target,read(owner.root,source));v.evidence[name]=target;}
    }
    // Preserve explicit evidence identities (for example saved material bindings),
    // so later saved-content publication can resolve their original guarded inputs.
    for(const [name,url]of Object.entries(owner.variant.evidence??{}) as [string,string][]){
     if(v.evidence[name])continue;if(path.posix.basename(name)!==name)throw Error('Unsafe variant evidence name '+name);
     const asset=copy(url),target=prefix+`variants/${item.id}/${name}`;put(target,output.get(asset)!);v.evidence[name]=target;
    }
    if(item.presentation?.previewImage){const preview=item.presentation.previewImage;if(pins.has(preview))item.presentation.previewImage=copy(preview);else if(existsSync(path.join(owner.root,preview))){const b=read(owner.root,preview);item.presentation.previewImage=put(prefix+'assets/'+hash(b)+path.posix.extname(preview),b);}else delete item.presentation.previewImage;}
    variants[item.id]=v;sources.push(...(m.sources??[]));item.manifestUrl=prefix+'manifest.json';
   }
   // Remove content-addressed copies of primary documents when no reference needs them? Keep pinned closure for deterministic provenance.
   const summaries=members.map(item=>({id:item.id,title:item.title,evidence:variants[item.id].evidence}));
   put(prefix+'IMPORT-REPORT.json',json({schemaVersion:1,familyId,baseFamilyId:members[0].baseFamilyId,edition:members[0].edition,variants:summaries,notes:'Saved playable variants aggregated mechanically; variant import reports remain authoritative. Integrity does not establish release or presentation approval.'}));
   put(prefix+'IMPORT-REPORT.md',Buffer.from(`# ${members[0].familyTitle} family\n\nSaved playable variants share content-addressed assets within this owner. Original and remastered families remain independent. Variant reports and source provenance remain authoritative; packaging performs no creative generation or approval.\n\n${members.map(item=>`- ${item.id}: variants/${item.id}/`).join('\n')}\n`));
   if(members[0].edition==='remastered')put(prefix+'REMASTER.md',Buffer.from(`# ${members[0].familyTitle} remastered family\n\nBase family: ${members[0].baseFamilyId}. This separate owner retains saved remaster assets, original continuation and per-variant REMASTER.md evidence. Variant notes define actual coverage, limitations and review status; family aggregation does not promote approval.\n`));
   const files=[...output].map(([url,b])=>({url,bytes:b.length,sha256:hash(b)})).sort((a,b)=>a.url.localeCompare(b.url));
   const identity=members[0],manifest={schemaVersion:2,kind,id:familyId,title:identity.familyTitle,baseFamilyId:identity.baseFamilyId,edition:identity.edition,referenceCommit:members.map(item=>owners.get(item.id)!.manifest.referenceCommit).find(Boolean)??'unknown',buildId:hash(json({variants,files})).slice(0,24),variants,files,sources:[...new Map(sources.map(s=>[JSON.stringify(s),s])).values()]};
   for(const [url,b]of output){mkdirSync(path.dirname(path.join(destinationRoot,url)),{recursive:true});writeFileSync(path.join(destinationRoot,url),b);}
   writeFileSync(path.join(destinationRoot,prefix,'manifest.json'),json(manifest));
  }
 }
 for(const launch of catalog.launches){const r=catalog.routes.find((i:any)=>i.id===launch.routeId),t=catalog.trains.find((i:any)=>i.id===launch.trainId);if(!r||!t)throw Error(`Missing launch variant ${launch.id}`);if(!r.familyId||!t.familyId)continue;Object.assign(launch,{routeFamilyId:r.familyId,trainFamilyId:t.familyId,routeManifestUrl:r.manifestUrl,trainManifestUrl:t.manifestUrl,manifestUrl:r.manifestUrl});}
 for(const entry of readdirSync(path.join(sourceRoot,'content'),{withFileTypes:true}))if(entry.isDirectory()&&!['routes','trains'].includes(entry.name))cpSync(path.join(sourceRoot,'content',entry.name),path.join(destinationRoot,'content',entry.name),{recursive:true});
 mkdirSync(path.join(destinationRoot,'content'),{recursive:true});writeFileSync(path.join(destinationRoot,'content/catalog.json'),json(catalog));
 pruneRetiredIslandOwner(destinationRoot,catalog);
 pruneRetiredTsuenWanOwner(destinationRoot,catalog);
 repairSavedFAnnouncements(destinationRoot);
 repairSavedPiccadillyAnnouncements(destinationRoot);
 applySavedPiccadillyCard(destinationRoot);
 repairSavedCabBrightness(destinationRoot);
 repairSavedC341Brightness(destinationRoot);
 restoreSavedTrainAudio(destinationRoot);
 pruneRetiredFOwner(destinationRoot,catalog);
 const measure=(root:string)=>{let files=0,bytes=0;const visit=(dir:string)=>{for(const e of readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,e.name);if(e.isDirectory())visit(p);else{files++;bytes+=statSync(p).size;}}};visit(path.join(root,'content'));return{files,bytes};};
 stats.before=measure(sourceRoot);stats.after=measure(destinationRoot);return stats;
}
/** Preserve recoverable source snapshot before replacing the public tree with verified staging. */
export function activateFamilyContent(publicRoot:string,stagedRoot:string,snapshotRoot:string){
 if(existsSync(snapshotRoot))throw Error(`Snapshot already exists: ${snapshotRoot}`);
 mkdirSync(path.dirname(snapshotRoot),{recursive:true});cpSync(path.join(publicRoot,'content'),snapshotRoot,{recursive:true});
 const displaced=path.join(publicRoot,`content-before-family-${Date.now()}`);renameSync(path.join(publicRoot,'content'),displaced);
 try{renameSync(path.join(stagedRoot,'content'),path.join(publicRoot,'content'));}catch(e){renameSync(displaced,path.join(publicRoot,'content'));throw e;}
 return {snapshotRoot,displaced};
}
/** Publish a completed mechanical overlay without ever overwriting the existing family inputs. */
export function publishFamilyOverlay(publicRoot:string,overlayRoot:string,catalog:unknown,options:{preserveUnchangedFamilies?:boolean}={}) {
 mkdirSync(path.join(overlayRoot,'content'),{recursive:true});writeFileSync(path.join(overlayRoot,'content/catalog.json'),json(catalog));
 const stageParent=path.resolve('reference-content/family-publication-staging');mkdirSync(stageParent,{recursive:true});
 const stage=mkdtempSync(path.join(stageParent,'stage-'));
 const stats=aggregateFamilyContent(publicRoot,stage,{overlayRoot});
 if(options.preserveUnchangedFamilies){
  const previous=JSON.parse(read(publicRoot,'/content/catalog.json').toString()),next=JSON.parse(read(stage,'/content/catalog.json').toString());
  const affected=new Set<string>();
  for(const plural of ['routes','trains']){
   const directory=path.join(overlayRoot,'content',plural);if(!existsSync(directory))continue;
   for(const id of readdirSync(directory)){
    const file=path.join(directory,id,'manifest.json');if(!existsSync(file))continue;const manifest=JSON.parse(readFileSync(file,'utf8'));
    for(const variant of manifest.schemaVersion===2?Object.keys(manifest.variants):[manifest.id]){const item=next[plural].find((item:any)=>item.id===variant);if(item?.familyId)affected.add(plural+'/'+item.familyId);}
   }
  }
  for(const plural of ['routes','trains']){
   for(const id of readdirSync(path.join(publicRoot,'content',plural)))if(!(plural==='routes'&&islandRetirementActive(next)&&id===ISLAND_ROUTE_RETIREMENT.retiredFamilyId)&&!affected.has(plural+'/'+id)&&!(plural==='trains'&&approvedTrainRetirements.some(retirement=>retirement.familyId===id&&next.trains.some((train:any)=>train.id===retirement.replacementId)))){const target=path.join(stage,'content',plural,id);rmSync(target,{recursive:true,force:true});cpSync(path.join(publicRoot,'content',plural,id),target,{recursive:true});}
   next[plural]=next[plural].map((item:any)=>{const old=previous[plural].find((old:any)=>old.id===item.id);return old&&!affected.has(plural+'/'+item.familyId)?old:item;});
  }
  next.launches=next.launches.map((launch:any)=>{const old=previous.launches.find((old:any)=>old.id===launch.id);return old&&old.trainId===launch.trainId&&!affected.has('routes/'+launch.routeFamilyId)&&!affected.has('trains/'+launch.trainFamilyId)?old:launch;});
  pruneRetiredIslandOwner(stage,next);
  pruneRetiredTsuenWanOwner(stage,next);
  writeFileSync(path.join(stage,'content/catalog.json'),json(applyLibraryMetadata(next)));
  repairSavedFAnnouncements(stage);
  repairSavedPiccadillyAnnouncements(stage);
  applySavedPiccadillyCard(stage);
  repairSavedCabBrightness(stage);
  repairSavedC341Brightness(stage);
  restoreSavedTrainAudio(stage);
  pruneRetiredFOwner(stage,next);
  const measure=(dir:string):{files:number;bytes:number}=>readdirSync(dir,{withFileTypes:true}).reduce((total,e)=>{const p=path.join(dir,e.name),item=e.isDirectory()?measure(p):{files:1,bytes:statSync(p).size};return{files:total.files+item.files,bytes:total.bytes+item.bytes};},{files:0,bytes:0});stats.after=measure(path.join(stage,'content'));
 }
 const verification=verifyCanonicalContent(stage);
 const snapshotRoot=path.resolve('reference-content/family-publication-snapshots',`${Date.now()}-${hash(json(catalog)).slice(0,8)}`);
 const result=activateFamilyContent(publicRoot,stage,snapshotRoot);rmSync(result.displaced,{recursive:true});rmSync(stage,{recursive:true});
 return {stats,verification,snapshotRoot};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 const destination=process.argv[2];if(!destination||destination.startsWith('--'))throw Error('Usage: families.ts <separate staging public root> [--activate]');
 const publicRoot=path.resolve('public'),stage=path.resolve(destination),stats=aggregateFamilyContent(publicRoot,stage),verification=verifyCanonicalContent(stage);
 const report:any={schemaVersion:1,stats,verification,stagedRoot:stage,activated:false};
 if(process.argv.includes('--activate')){const snapshotRoot=path.resolve('reference-content/family-migration-snapshots',`${Date.now()}`),activated=activateFamilyContent(publicRoot,stage,snapshotRoot);rmSync(activated.displaced,{recursive:true});report.activated=true;report.snapshotRoot=snapshotRoot;}
 const reportPath=path.resolve('reference-content/family-migration/report.json');mkdirSync(path.dirname(reportPath),{recursive:true});writeFileSync(reportPath,json(report));console.log(JSON.stringify(report,null,2));
}
