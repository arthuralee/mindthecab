import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {hasSourceCab} from '../../src/import/legacyPanel';
const hash=(value:string|Uint8Array)=>createHash('sha256').update(value).digest('hex');
/** Reuse an imported source cab in a prepared variant without replacing its train physics/audio. */
export function recoverPreparedSourceCab(publicRoot:string,familyId='a279',targetId='a279',sourceId='train-kwun-tong-line-a279-a262'){
 const ownerRoot=path.resolve(publicRoot),file=path.join(ownerRoot,'content/trains',familyId,'manifest.json');
 const manifest=JSON.parse(readFileSync(file,'utf8')),target=manifest.variants[targetId],source=manifest.variants[sourceId];
 if(!target||!source)throw new Error('Source cab recovery requires both prepared and imported variants');
 const read=(url:string)=>JSON.parse(readFileSync(path.join(ownerRoot,url),'utf8'));
 const panel=read(source.panelUrl),train=read(source.trainUrl);
 if(!panel.animatedCab||!hasSourceCab(panel,source.assets))throw new Error('Source cab recovery requires validated saved cab meshes');
 panel.animatedCab.driverEye=train.cockpit;panel.animatedCab.carLengthMeters=train.car.lengthMeters;
 const assets={...target.assets};
 const visit=(id:string)=>{if(!source.assets[id])throw new Error('Missing source cab dependency '+id);assets[id]=source.assets[id];for(const dependency of source.assets[id].dependencies??[])visit(dependency);};
 for(const part of panel.animatedCab.parts)for(const id of part.states)if(id!==null)visit(id);
 const bytes=JSON.stringify(panel,null,2)+'\n';writeFileSync(path.join(ownerRoot,target.panelUrl),bytes);
 target.assets=assets;target.presentation={...target.presentation,cabKind:'source',cameraEye:train.cockpit,cameraPitchRadians:.191986217719376};
 const noteUrl=target.panelUrl.replace(/[^/]+$/, 'CAB-RECOVERY.md');
 const note='# Source cab recovery\n\nThe prepared variant reuses the saved original animated cab meshes from '+sourceId+'. Source speed, pressure, handle and door bindings are typed data; native scripts and plugins are not executed. Source motion damping remains unsupported. The prepared train physics and source audio are retained. Cab placement uses the source driver eye and half-car coordinate origin.\n';
 writeFileSync(path.join(ownerRoot,noteUrl),note);target.evidence={...target.evidence,'CAB-RECOVERY.md':noteUrl};
 const notePin={url:noteUrl,sha256:hash(note),bytes:Buffer.byteLength(note)},prior=manifest.files.findIndex((entry:any)=>entry.url===noteUrl);if(prior>=0)manifest.files[prior]=notePin;else manifest.files.push(notePin);
 if(target.title)target.title=target.title.replace(' · generic cab','');
 const pin=manifest.files.find((entry:any)=>entry.url===target.panelUrl);if(!pin)throw new Error('Prepared panel is not pinned');pin.sha256=hash(bytes);pin.bytes=Buffer.byteLength(bytes);
 manifest.buildId=hash(JSON.stringify({variants:manifest.variants,files:manifest.files})).slice(0,24);
 writeFileSync(file,JSON.stringify(manifest,null,2)+'\n');
 const catalogFile=path.join(ownerRoot,'content/catalog.json');
 if(existsSync(catalogFile)){const catalog=JSON.parse(readFileSync(catalogFile,'utf8'));for(const train of catalog.trains)if(train.id===targetId)train.title=train.title.replace(' · generic cab','');for(const launch of catalog.launches)if(launch.trainId===targetId){launch.title=launch.title.replace(' · generic cab','');if(launch.description)launch.description=launch.description.replace('Generic cab; native plugins and animated panel unavailable.','Recovered original source cab; native plugins remain unavailable.');}writeFileSync(catalogFile,JSON.stringify(catalog,null,2)+'\n');}
 return {familyId,targetId,sourceId,parts:panel.animatedCab.parts.length};
}
