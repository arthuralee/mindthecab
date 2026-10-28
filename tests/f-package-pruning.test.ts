import {afterEach,expect,it} from 'vitest';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import type {ContentLibrary} from '../src/content/library';
import {pruneFamilyOwner} from '../tools/content/pruneFamily';
import {F_SERVICE_SELECTION,pruneRetiredFOwner} from '../tools/content/fServiceSelection';
import {stage} from '../tools/hosting/publish';
import {aggregateFamilyContent} from '../tools/content/families';
import {verifyCanonicalContent} from '../tools/content/verify';
const roots:string[]=[];
afterEach(()=>{for(const root of roots.splice(0))rmSync(root,{recursive:true,force:true});});
function fixture(family='example',ids=['kept','retired']){
 const root=mkdtempSync(path.join(tmpdir(),'prune-family-'));roots.push(root);const prefix=`/content/routes/${family}/`,pins:any[]=[],variants:any={};
 const put=(tail:string,body:string)=>{const bytes=Buffer.from(body),url=prefix+tail;mkdirSync(path.dirname(path.join(root,url)),{recursive:true});writeFileSync(path.join(root,url),bytes);pins.push({url,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});return url;};
 const bin=put('assets/shared.bin','exact shared geometry'),mesh=put('assets/scene.gltf',JSON.stringify({buffers:[{uri:'shared.bin'}]})),audio=put('assets/audio.wav','exact recording'),delivery=put('assets/delivery.json',JSON.stringify({chunks:[{url:audio}]})),preview=put('assets/preview.png','preview');
 put('assets/dead.bin','unreachable');put('faithful-evidence/approval.json',JSON.stringify({provenance:{source:'/content/private/old.bin'}}));
 for(const id of ids){const serviceUrl=put(`variants/${id}/service.json`,JSON.stringify({id,assets:{mesh:{url:mesh}},provenance:{source:'/content/private/source'}})),report=put(`variants/${id}/IMPORT-REPORT.md`,'exact limitations');variants[id]={id,title:id,serviceUrl,deliveryManifestUrl:delivery,evidence:{'IMPORT-REPORT.md':report}};}
 const file=path.join(root,prefix,'manifest.json'),save=()=>writeFileSync(file,JSON.stringify({schemaVersion:2,kind:'route',id:family,title:family,baseFamilyId:family,edition:'remastered',variants,files:pins,sources:[]}));save();
 const catalog={schemaVersion:1,defaultLaunchId:'',routes:ids.map(id=>({id,title:id,familyId:family,manifestUrl:prefix+'manifest.json',sourcePath:'opaque',availability:'supported',presentation:{previewImage:preview}})),trains:[],launches:[]} as ContentLibrary;
 return {root,prefix,pins,variants,catalog,file,save,put};
}
it('keeps exact service, relative glTF resources, delivery audio, previews and variant evidence; removes dead/retired files and is idempotent',()=>{
 const f=fixture(),service=readFileSync(path.join(f.root,f.variants.kept.serviceUrl));f.put('untracked.bin','untracked');f.save();
 const result=pruneFamilyOwner(path.relative(process.cwd(),f.root),'routes','example',['kept'],{...f.catalog,routes:f.catalog.routes.slice(0,1)}),m=JSON.parse(readFileSync(f.file,'utf8'));
 expect(Object.keys(m.variants)).toEqual(['kept']);expect(m.variants.kept).toEqual(f.variants.kept);expect(readFileSync(path.join(f.root,f.variants.kept.serviceUrl))).toEqual(service);
 for(const tail of ['assets/shared.bin','assets/scene.gltf','assets/audio.wav','assets/delivery.json','assets/preview.png','variants/kept/IMPORT-REPORT.md'])expect(existsSync(path.join(f.root,f.prefix,tail))).toBe(true);
 for(const tail of ['assets/dead.bin','untracked.bin','faithful-evidence','variants/retired'])expect(existsSync(path.join(f.root,f.prefix,tail))).toBe(false);
 expect(result.removedVariants).toEqual(['retired']);const once=readFileSync(f.file);pruneFamilyOwner(f.root,'routes','example',['kept'],{...f.catalog,routes:f.catalog.routes.slice(0,1)});expect(readFileSync(f.file)).toEqual(once);
});
it('fails before mutation for changed pins, cross-owner dependencies and missing variants',()=>{
 const f=fixture(),before=readFileSync(f.file);writeFileSync(path.join(f.root,f.prefix,'assets/shared.bin'),'changed');
 expect(()=>pruneFamilyOwner(f.root,'routes','example',['kept'],f.catalog)).toThrow('Changed/unpinned');expect(readFileSync(f.file)).toEqual(before);expect(existsSync(path.join(f.root,f.prefix,'variants/retired'))).toBe(true);
 expect(()=>pruneFamilyOwner(f.root,'routes','example',['missing'],f.catalog)).toThrow('Missing retained');
 const g=fixture();g.variants.kept.deliveryManifestUrl='/content/routes/other/file.json';g.save();expect(()=>pruneFamilyOwner(g.root,'routes','example',['kept'],g.catalog)).toThrow('Cross-owner');
});
it('preserves an owner audio delivery report and rejects a missing report pin',()=>{
 const f=fixture(),reportUrl=f.put('AUDIO-DELIVERY.json',JSON.stringify({profile:'flac16-v1',provenance:{source:'/content/private/master.wav'}}));f.save();
 const manifest={...JSON.parse(readFileSync(f.file,'utf8')),audioDelivery:{profile:'flac16-v1',reportUrl}};writeFileSync(f.file,JSON.stringify(manifest));
 const report=readFileSync(path.join(f.root,reportUrl)),catalog={...f.catalog,routes:f.catalog.routes.slice(0,1)};
 writeFileSync(path.join(f.root,'content/catalog.json'),JSON.stringify(catalog));
 pruneFamilyOwner(f.root,'routes','example',['kept'],catalog);
 const pruned=JSON.parse(readFileSync(f.file,'utf8'));
 expect(pruned.audioDelivery).toEqual(manifest.audioDelivery);expect(readFileSync(path.join(f.root,reportUrl))).toEqual(report);
 expect(pruned.files.some((pin:any)=>pin.url===reportUrl)).toBe(true);expect(()=>verifyCanonicalContent(f.root)).not.toThrow();
 pruned.files=pruned.files.filter((pin:any)=>pin.url!==reportUrl);writeFileSync(f.file,JSON.stringify(pruned));
 expect(()=>verifyCanonicalContent(f.root)).toThrow('External or unpinned package dependency '+reportUrl);
 expect(()=>pruneFamilyOwner(f.root,'routes','example',['kept'],catalog)).toThrow('Changed/unpinned pruning input '+reportUrl);
});
it('prunes an old full F package again at upload staging without mutating its source or restoring retired choices',()=>{
 const ids=F_SERVICE_SELECTION.retainedSourceIds.map(id=>id+'-remastered'),retired=F_SERVICE_SELECTION.retiredSourceIds[0]+'-remastered',f=fixture('nyc-f-remastered',[...ids,retired]);
 const catalog={...f.catalog,routes:f.catalog.routes.filter(r=>r.id!==retired)},before=readFileSync(f.file);
 mkdirSync(path.join(f.root,'content'),{recursive:true});writeFileSync(path.join(f.root,'content/catalog.json'),JSON.stringify(catalog));
 // A trainless selection still exercises the real saved-family staging/verification path.
 const staged=stage(f.root,catalog,{routes:catalog.routes,trains:[],launches:[],families:['/content/routes/nyc-f-remastered/manifest.json']});roots.push(staged.root);
 expect(Object.keys(JSON.parse(readFileSync(path.join(staged.root,'content/routes/nyc-f-remastered/manifest.json'),'utf8')).variants).sort()).toEqual(ids.sort());
 expect(existsSync(path.join(staged.root,f.prefix,'variants',retired))).toBe(false);expect(readFileSync(f.file)).toEqual(before);
 f.variants['unknown-new-service']={id:'unknown-new-service'};f.save();expect(()=>pruneRetiredFOwner(f.root,catalog)).toThrow('Unreviewed F package');
});
it('preserves explicit variant evidence through generic family assembly',()=>{
 const f=fixture('example',['kept']),evidence=f.put('variants/kept/GROUND.json',JSON.stringify({source:'private-current-candidate',approvalSha256:'hash'}));f.variants.kept.evidence['GROUND.json']=evidence;f.save();
 mkdirSync(path.join(f.root,'content/trains'));writeFileSync(path.join(f.root,'content/catalog.json'),JSON.stringify({...f.catalog,routes:f.catalog.routes.map(r=>({...r,baseFamilyId:'example',edition:'remastered',familyTitle:'Example'}))}));const output=mkdtempSync(path.join(tmpdir(),'prune-aggregate-'));roots.push(output);aggregateFamilyContent(f.root,output);
 const m=JSON.parse(readFileSync(path.join(output,f.prefix,'manifest.json'),'utf8'));expect(JSON.parse(readFileSync(path.join(output,m.variants.kept.evidence['GROUND.json']),'utf8'))).toEqual({source:'private-current-candidate',approvalSha256:'hash'});
});
