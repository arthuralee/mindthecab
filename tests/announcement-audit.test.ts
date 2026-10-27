import {afterEach,expect,it} from 'vitest';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {sha256} from '../tools/content/saved-inputs';
import {auditAnnouncements,type AnnouncementAuditPolicy} from '../tools/audio/audit-announcements';
const roots:string[]=[];afterEach(()=>{for(const root of roots.splice(0))rmSync(root,{recursive:true,force:true});});
function fixture(){
 const root=mkdtempSync(path.join(tmpdir(),'announcement-audit-'));roots.push(root);const pub=path.join(root,'public'),source=path.join(root,'sources'),baseline=path.join(root,'baseline'),prefix='/content/routes/opaque-family/',files:any[]=[];
 const wav=Buffer.from('RIFF0000WAVE'),flac=Buffer.from('fLaC00000000');
 const putSource=(name:string,b:Buffer)=>{mkdirSync(path.dirname(path.join(source,name)),{recursive:true});writeFileSync(path.join(source,name),b);return{path:name,sha256:sha256(b)};};
 const routeSource=putSource('original.csv',Buffer.from('unchanged original route'));
 // Deliberately contradict container heuristics: explicit provenance owns style.
 const automatic=putSource('sets/automatic/call.wav',wav),manual=putSource('sets/manual/call.flac',flac);
 const put=(tail:string,b:Buffer)=>{const url=prefix+tail;mkdirSync(path.dirname(path.join(pub,url)),{recursive:true});writeFileSync(path.join(pub,url),b);const pin={url,sha256:sha256(b),bytes:b.length};files.push(pin);return pin;};
 const autoPin=put('assets/automatic.flac',flac),manualPin=put('assets/manual.wav',wav);
 const assets={a:{id:'a',kind:'audio',...autoPin,sourcePath:automatic.path,sourceSha256:automatic.sha256},b:{id:'b',kind:'audio',...manualPin,sourcePath:manual.path,sourceSha256:manual.sha256}};
 const stop={id:'station',name:'Station',positionMeters:100,sourceLine:1,departureAssetId:'b',departureSoundDurationSeconds:3};
 const service={id:'opaque-current',report:{sourceSha256:routeSource.sha256},announcements:[{id:'approach',positionMeters:90,sourceLine:1,assetId:'a'}],serviceStops:[stop],assets};
 const servicePin=put('variants/opaque-current/service.json',Buffer.from(JSON.stringify(service)));
 const owner={schemaVersion:2,kind:'route',id:'opaque-family',variants:{'opaque-current':{id:'opaque-current',serviceUrl:servicePin.url,provenance:{sourceVariantId:'opaque-original'}}},files};
 writeFileSync(path.join(pub,prefix,'manifest.json'),JSON.stringify(owner));
 const catalog={schemaVersion:1,defaultLaunchId:'launch',routes:[{id:'opaque-current',familyId:'opaque-family',manifestUrl:prefix+'manifest.json',sourcePath:'original.csv',title:'Authored Manual choice'}],trains:[],launches:[{id:'launch',routeId:'opaque-current',scenarioOverride:{serviceStops:[stop]}}]};
 writeFileSync(path.join(pub,'content/catalog.json'),JSON.stringify(catalog));
 const original={...service,id:'opaque-original',announcements:[]},b=Buffer.from(JSON.stringify(original)),oldUrl='/content/routes/old-family/service.json';mkdirSync(baseline);writeFileSync(path.join(baseline,'service.json'),b);writeFileSync(path.join(baseline,'manifest.json'),JSON.stringify({id:'old-family',variants:{'opaque-original':{serviceUrl:oldUrl}},files:[{url:oldUrl,sha256:sha256(b),bytes:b.length}]}));
 const policy:AnnouncementAuditPolicy={schemaVersion:1,familyId:'opaque-family',classificationBasis:'explicit source provenance',sourceFormats:{'.wav':'manual','.flac':'automatic'},sourceSets:{'sets/automatic/':'automatic','sets/manual/':'manual'},recordingDirectories:['sets/automatic','sets/manual'],routes:{'opaque-current':'manual'}};
 return{pub,source,baseline,policy,catalog,service,owner};
}
it('classifies explicit recording provenance independently of source/delivery extensions and identifies repair additions versus preserved bindings',()=>{
 const f=fixture(),before=readFileSync(path.join(f.pub,'content/catalog.json')),report=auditAnnouncements(f.pub,f.source,f.policy,undefined,f.baseline);
 expect(report.summary).toMatchObject({variants:1,cues:2,mismatches:1,launchIssues:0,integrityIssues:0,changes:{'added-by-repair':1,preserved:1}});
 expect(report.cues[0]).toMatchObject({actualStyle:'automatic',sourceContainer:'.wav',deliveryContainer:'.flac',change:'added-by-repair'});
 expect(report.cues[1]).toMatchObject({actualStyle:'manual',sourceContainer:'.flac',deliveryContainer:'.wav',change:'preserved'});
 expect(readFileSync(path.join(f.pub,'content/catalog.json'))).toEqual(before);
});
it('reports launch overrides that replace package cues',()=>{
 const f=fixture();f.catalog.launches[0].scenarioOverride.serviceStops[0]={...f.catalog.launches[0].scenarioOverride.serviceStops[0],departureAssetId:'wrong'};
 writeFileSync(path.join(f.pub,'content/catalog.json'),JSON.stringify(f.catalog));expect(auditAnnouncements(f.pub,f.source,f.policy).launchIssues).toEqual([{launchId:'launch',stopId:'station',key:'departureAssetId',package:'b',launch:'wrong'}]);
});
it('refuses changed source bytes, changed package pins and policy coverage gaps',()=>{
 const f=fixture();writeFileSync(path.join(f.source,'sets/automatic/call.wav'),'changed');expect(()=>auditAnnouncements(f.pub,f.source,f.policy)).toThrow('Source extension/container conflict');
 const g=fixture();writeFileSync(path.join(g.pub,'content/routes/opaque-family/variants/opaque-current/service.json'),'changed');expect(()=>auditAnnouncements(g.pub,g.source,g.policy)).toThrow('Content hash mismatch');
 expect(()=>auditAnnouncements(g.pub,g.source,{...g.policy,routes:{}})).toThrow('Audit policy differs');
});
