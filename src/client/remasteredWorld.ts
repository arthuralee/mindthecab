import '@babylonjs/loaders/glTF';
import type { GLTFFileLoader } from '@babylonjs/loaders/glTF/glTFFileLoader';
import { Engine, Scene, SceneLoader, FreeCamera, Vector3, Color4, Color3, HemisphericLight, PointLight, PBRMaterial, Texture, FxaaPostProcess, Plane, TransformNode, type AssetContainer, type BaseTexture } from '@babylonjs/core';
import type { RemasteredManifest } from '../content/remastered';
import type { ImportedService } from '../content/imported';
import type { TrackSample } from '../core/contracts';
import { stationAt } from '../remaster/islandLine';
import { advanceDoorFraction, platformDoorTarget } from './platformDoors';
import { artCabReadings, artCabNeedleRadians } from './cabReadings';
import { ContentDelivery, type DeliveryChunk } from './contentDelivery';
export type RuntimeManifest = RemasteredManifest;
type Chunk = DeliveryChunk & { placementIds?: string[]; presentation?: string; clipBoundary?: {distance:number;side:'before'|'after'} };
export async function createRemasteredWorld(canvas: HTMLCanvasElement, service: ImportedService, sample: (distance:number)=>TrackSample, eye:{xMeters:number;yMeters:number;zMeters:number}, manifest: RuntimeManifest) {
    const engine = new Engine(canvas, true, { preserveDrawingBuffer: true });
    const scene = new Scene(engine); scene.clearColor = new Color4(.025,.033,.028,1);
    scene.fogMode = Scene.FOGMODE_EXP2; scene.fogDensity=.011; scene.fogColor=new Color3(.025,.033,.028);
    const camera = new FreeCamera('A246 driver',new Vector3(),scene); camera.minZ=.08; camera.maxZ=100; camera.fov=Math.PI/4;
    const imageTreatment=manifest.worldBindings?.imageTreatment;
    const fxaa=imageTreatment?.fxaa ? new FxaaPostProcess('softened texture edges',1,camera) : null;
    const ambient = new HemisphericLight('art/soft architectural fill',new Vector3(.3,1,-.2),scene); ambient.diffuse=new Color3(.82,.79,.68);ambient.groundColor=new Color3(.06,.065,.06);ambient.intensity=.22;
    const lamps=[0,1,2].map(i=>{const l=new PointLight(`art/local practical ${i}`,Vector3.Zero(),scene);l.range=22;l.falloffType=PointLight.FALLOFF_PHYSICAL;return l;});
    let original = false, cabVisible = true;
    const platformLeaves=new Map<string,{node:TransformNode;closed:Vector3}>();
    const doorStates = new Map((manifest.worldBindings?.platformDoors??[]).map(door=>[door.stopMeters,{fraction:0,target:0}]));
    const sourceLayout=!!manifest.worldBindings?.stations?.length;
    const stations = manifest.worldBindings?.stations ?? [{id:'study',name:'Sheung Wan',startMeters:390,endMeters:520,stopMeters:445,accent:'orange'}];
    let lastDoorFrame=performance.now();
    const textures = new Map<string,{ texture:BaseTexture; refs:number }>();
    const assets = new Map<string,{ container:AssetContainer; refs:number }>();
    const pendingAssets=new Map<string,{promise:Promise<{container:AssetContainer;refs:number}>;claims:number}>();
    let decodeQueue: Promise<void> = Promise.resolve();
    let fetchedBytes=0;
    async function loadContainer(url:string, signal?:AbortSignal, hash?:string, scenery=false) {
        const response=await fetch(url,{signal}); if(!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
        const bytes=await response.arrayBuffer(); fetchedBytes+=bytes.byteLength;
        if(hash){const digest=await crypto.subtle.digest('SHA-256',bytes);const actual=[...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('');if(actual!==hash)throw new Error(`Pinned content hash mismatch: ${url}`);}
        const document=JSON.parse(new TextDecoder().decode(bytes));
        for(const r of [...(document.images??[]),...(document.buffers??[])])if(r.uri)r.uri=new URL(r.uri,new URL(url,location.href)).href;
        const prior=decodeQueue;let release!:()=>void;decodeQueue=new Promise<void>(resolve=>{release=resolve;});await prior;
        const decoded:{meshes:import('@babylonjs/core').AbstractMesh[];materials:import('@babylonjs/core').Material[];textures:BaseTexture[]}={meshes:[],materials:[],textures:[]};
        const observer=SceneLoader.OnPluginActivatedObservable.add(plugin=>{
            if(plugin.name!=='gltf')return;const loader=plugin as GLTFFileLoader;
            loader.onMeshLoadedObservable.add(mesh=>decoded.meshes.push(mesh));
            loader.onMaterialLoadedObservable.add(material=>decoded.materials.push(material));
            loader.onTextureLoadedObservable.add(texture=>decoded.textures.push(texture));
        });
        let container:AssetContainer;
        try { if(signal?.aborted)throw new DOMException('Superseded scenery request','AbortError');container=await SceneLoader.LoadAssetContainerAsync('',`data:${JSON.stringify(document)}`,scene,undefined,'.gltf'); }
        catch(error){for(const mesh of decoded.meshes)if(!mesh.isDisposed())mesh.dispose();for(const material of decoded.materials)material.dispose(false,false);for(const texture of decoded.textures)texture.dispose();throw error;}
        finally{SceneLoader.OnPluginActivatedObservable.remove(observer);release();}

        if(scenery&&imageTreatment)for(const texture of container.textures){texture.anisotropicFilteringLevel=imageTreatment.anisotropy;if(texture instanceof Texture)texture.updateSamplingMode(Texture.TRILINEAR_SAMPLINGMODE);}
        // glTF loader may create duplicate texture wrappers for shared URLs. Replace
        // material slots with a single owned texture and count container references.
        const owned:string[]=[];
        for(const texture of [...container.textures]){
            const raw=(texture as BaseTexture & {url?:string}).url ?? texture.name;
            const http=raw.indexOf('http');const key=http>=0?raw.slice(http):raw;
            const known=textures.get(key);
            if(known){
                for(const material of container.materials)for(const slot of ['albedoTexture','bumpTexture','emissiveTexture','metallicTexture','ambientTexture','opacityTexture']){
                    const m=material as unknown as Record<string,unknown>;if(m[slot]===texture)m[slot]=known.texture;
                }
                texture.dispose();container.textures.splice(container.textures.indexOf(texture),1);known.refs++;
            }else textures.set(key,{texture,refs:1});
            owned.push(key);
        }
        const dispose=container.dispose.bind(container);
        container.dispose=()=>{container.textures.length=0;dispose();for(const key of owned){const entry=textures.get(key)!;if(--entry.refs===0){entry.texture.dispose();textures.delete(key);}}};
        return container;
    }
    async function load(chunk:Chunk,signal:AbortSignal){
        const instances:{dispose():void}[]=[];const acquired:string[]=[];
        try{
            if(chunk.placementIds){
                const placements=service.placements.filter(p=>chunk.placementIds!.includes(p.id));
                for(const id of [...new Set(placements.map(p=>p.assetId))]){
                    let entry=assets.get(id);
                    if(entry)entry.refs++;
                    else{
                        let pending=pendingAssets.get(id);
                        if(!pending){
                            const asset=service.assets[id];
                            const task={claims:0,promise:null as unknown as Promise<{container:AssetContainer;refs:number}>};
                            task.promise=loadContainer(asset.url).then(container=>{for(const material of container.materials)if(material instanceof PBRMaterial)material.unlit=true;const value={container,refs:task.claims};assets.set(id,value);return value;}).finally(()=>pendingAssets.delete(id));
                            pending=task;pendingAssets.set(id,task);
                        }
                        pending.claims++;entry=await pending.promise;
                    }
                    acquired.push(id);if(signal.aborted)throw new DOMException('Superseded scenery request','AbortError');
                    for(const p of placements.filter(p=>p.assetId===id)){
                        const parent=new TransformNode(p.id,scene);parent.position.set(p.position.x,p.position.y,p.position.z);parent.rotation.set(p.pitchRadians,p.yawRadians,p.rollRadians);
                        const instance=entry.container.instantiateModelsToScene(name=>`${chunk.id}/${name}`,!!chunk.clipBoundary,{doNotInstantiate:!!chunk.clipBoundary});for(const node of instance.rootNodes)node.parent=parent;
                        const ownedMaterials=new Set<import('@babylonjs/core').Material>();
                        if(chunk.clipBoundary){const boundary=sample(chunk.clipBoundary.distance),sign=chunk.clipBoundary.side==='after'?-1:1;const normal=new Vector3(Math.sin(boundary.headingRadians),Math.sin(boundary.pitchRadians),Math.cos(boundary.headingRadians)).scale(sign);const plane=Plane.FromPositionAndNormal(new Vector3(boundary.position.x,boundary.position.y,boundary.position.z),normal);for(const mesh of parent.getChildMeshes())if(mesh.material){mesh.material.clipPlane=plane;ownedMaterials.add(mesh.material);}}
                        instances.push({dispose:()=>{instance.dispose();parent.dispose();for(const material of ownedMaterials)material.dispose(false,false);}});
                    }
                }
            }else{const r=manifest.resources[chunk.resourceId];const container=await loadContainer(r.url,signal,r.sha256,true);container.addAllToScene();
                for(const binding of manifest.worldBindings?.platformDoors??[])for(const name of [binding.leftNode,binding.rightNode]){const node=[...container.transformNodes,...container.meshes].find(n=>n.name===name);if(node)platformLeaves.set(name,{node,closed:node.position.clone()});}
                instances.push({dispose(){for(const [name,leaf] of platformLeaves)if((container.transformNodes.includes(leaf.node)||container.meshes.includes(leaf.node as import('@babylonjs/core').AbstractMesh)))platformLeaves.delete(name);container.dispose();}});}
        }catch(error){for(const i of instances)i.dispose();for(const id of acquired){const a=assets.get(id)!;if(--a.refs===0){a.container.dispose();assets.delete(id);}}throw error;}
        return {dispose(){for(const i of instances)i.dispose();for(const id of acquired){const a=assets.get(id)!;if(--a.refs===0){a.container.dispose();assets.delete(id);}}}};
    }
    const primary=manifest.chunks as Chunk[], baseline=(manifest.originalChunks??[]) as Chunk[];
    const start=primary[0].startMeters,end=primary.at(-1)!.endMeters;
    const outside:Chunk[]=baseline.flatMap(c=>[...(c.startMeters<start?[{...c,id:c.id+'-before',endMeters:Math.min(c.endMeters,start),...(c.endMeters>start?{clipBoundary:{distance:start,side:'before' as const},placementIds:c.placementIds?.filter(id=>service.placements.some(p=>p.id===id&&p.positionMeters<start))}: {})}]:[]),...(c.endMeters>end?[{...c,id:c.id+'-after',startMeters:Math.max(c.startMeters,end),...(c.startMeters<end?{clipBoundary:{distance:end,side:'after' as const},placementIds:c.placementIds?.filter(id=>service.placements.some(p=>p.id===id&&p.positionMeters>=end-25))}: {})}]:[])]);
    const routeEnd=service.geometry.at(-1)!.startMeters+service.geometry.at(-1)!.lengthMeters;
    const continuation=outside.filter(chunk=>chunk.startMeters<routeEnd);
    let delivery=new ContentDelivery([...primary,...continuation].sort((a,b)=>a.startMeters-b.startMeters),load);
    const cabResource=manifest.resources[manifest.cab.resourceId];
    const cab=await loadContainer(cabResource.url,undefined,cabResource.sha256);cab.addAllToScene();
    for(const root of cab.rootNodes)root.parent=camera;
    ambient.excludedMeshes=cab.meshes;
    for(const light of cab.lights) light.includedOnlyMeshes=cab.meshes;
    function binding(name:string){const node=cab.transformNodes.find(n=>n.name===manifest.cab.bindings[name])??cab.meshes.find(n=>n.name===manifest.cab.bindings[name]);if(node?.rotationQuaternion){node.rotation.copyFrom(node.rotationQuaternion.toEulerAngles());node.rotationQuaternion=null;}return node;}
    return {engine,scene,camera, baselineRoots:[],
        setOriginal(value:boolean){if(original===value)return;original=value;if(fxaa){if(value)camera.detachPostProcess(fxaa);else camera.attachPostProcess(fxaa);}delivery.dispose();delivery=new ContentDelivery(value?baseline:[...primary,...continuation].sort((a,b)=>a.startMeters-b.startMeters),load);},
        setCabEnabled(value:boolean){cabVisible=value;for(const root of cab.rootNodes)root.setEnabled(value&&!original);},
        update(distance:number,speed:number){return delivery.update(distance,speed);},retry(){delivery.retry();},
        renderCab(state:{positionMeters:number;speedMps:number;brakeCylinderPressurePa:number;mainReservoirPressurePa:number;powerNotch:number;brakeNotch:number;doorsOpen:boolean;emergencyBrake:boolean}){
            const now=performance.now(),dt=(now-lastDoorFrame)/1000;lastDoorFrame=now;
            for(const [stopMeters,door] of doorStates) {door.target=platformDoorTarget(state,stopMeters);door.fraction=advanceDoorFraction(door.fraction,door.target,dt);}
            for(const binding of manifest.worldBindings?.platformDoors??[])for(const [name,sign] of [[binding.leftNode,-1],[binding.rightNode,1]] as const){const leaf=platformLeaves.get(name);if(leaf){leaf.node.position.copyFrom(leaf.closed);leaf.node.position.addInPlace(Vector3.FromArray(binding.slideVector).scale(sign*binding.travelMeters*(doorStates.get(binding.stopMeters)?.fraction??0)));}}
            const reading=artCabReadings(state);
            const speed=binding('speedNeedle');if(speed)speed.rotation.z=-artCabNeedleRadians(reading.speedKmh,120);
            for(const [key,kpa] of [['brakeNeedle',reading.brakeCylinderKpa],['reservoirNeedle',reading.mainReservoirKpa]] as const){const n=binding(key);if(n)n.rotation.z=-artCabNeedleRadians(kpa,1000);}
            const handle=binding('handle');if(handle)handle.rotation.y=-reading.handleRadians;
            for(const [key,active,hex] of [['doorsMaterial',reading.doorsClosed,'#69a942'],['emergencyMaterial',reading.emergencyBrake,'#ef3825']] as const){const material=cab.materials.find(m=>m.name===manifest.cab.bindings[key]) as import('@babylonjs/core').PBRMaterial|undefined;if(material){material.albedoColor=Color3.FromHexString(active?hex:key==='doorsMaterial'?'#263322':'#4f1712');material.emissiveColor=Color3.FromHexString(active?hex:'#000000').scale(.4);}}
            const halfWidth=Math.tan(camera.fov/2)*engine.getAspectRatio(camera)*1.19;const left=binding('leftFrame'),right=binding('rightFrame');if(left)left.position.x=-halfWidth+.018;if(right)right.position.x=halfWidth-.018;
            for(const root of cab.rootNodes)root.setEnabled(cabVisible&&!original);
        },
        setBaselineEnabled(_value:boolean){},setStudyAtmosphere(_value:boolean){},
        render(distance:number,before?:()=>void){ambient.intensity=original?1:stationAt(stations,distance)?(sourceLayout ? .48 : .22):.085;for(let i=0;i<lamps.length;i++){const d=Math.max(start+2,Math.min(end-4,distance+[0,13,34][i]));const p=sample(d),platform=!!stationAt(stations,d),x=platform?(sourceLayout?(stationAt(stations,d)?.side??1)*3.2:2.2):0;lamps[i].position.set(p.position.x+Math.cos(p.headingRadians)*x-Math.sin(p.headingRadians)*Math.sin(p.pitchRadians)*3.7,p.position.y+Math.cos(p.pitchRadians)*3.7,p.position.z-Math.sin(p.headingRadians)*x-Math.cos(p.headingRadians)*Math.sin(p.pitchRadians)*3.7);lamps[i].intensity=original?0:platform?(sourceLayout?24:17):5;lamps[i].diffuse.set(1,platform?.87:.94,platform?.66:.85);lamps[i].excludedMeshes=cab.meshes;}scene.fogMode=original?Scene.FOGMODE_NONE:Scene.FOGMODE_EXP2;const pose=sample(Math.max(0,distance+eye.zMeters));camera.position.set(pose.position.x+Math.cos(pose.headingRadians)*eye.xMeters,pose.position.y+eye.yMeters,pose.position.z-Math.sin(pose.headingRadians)*eye.xMeters);camera.rotation.set(.191986217719376-pose.pitchRadians,pose.headingRadians,0);before?.();scene.render();},resize:()=>engine.resize(),
        resources:()=>({imageTreatment:imageTreatment?{...imageTreatment,fxaaActive:!!fxaa&&!original,sceneryFilterLevels:[...new Set([...textures.values()].map(entry=>entry.texture.anisotropicFilteringLevel))]}:null,lighting:{station:stationAt(stations,delivery.position??0)?.name??null,ambient:ambient.intensity,lamps:lamps.map(l=>({position:l.position.asArray(),intensity:l.intensity}))},platformDoors:{fraction:doorStates.values().next().value?.fraction??0,target:doorStates.values().next().value?.target??0,stations:[...doorStates].map(([stopMeters,state])=>({stopMeters,...state})),leaves:[...platformLeaves].map(([name,leaf])=>({name,position:leaf.node.position.asArray(),closed:leaf.closed.asArray()}))},cabBindings:Object.fromEntries(['speedNeedle','brakeNeedle','reservoirNeedle','handle'].map(key=>{const n=binding(key);return [key,n?{rotation:n.rotation.asArray(),quaternion:n.rotationQuaternion?.asArray()??null}:null];})),buildId:manifest.buildId,delivery:delivery.resources(),sceneMeshes:scene.meshes.length,estimatedGeometryBytes:scene.geometries.reduce((sum,g)=>sum+['position','normal','uv','color'].reduce((n,k)=>n+(g.getVerticesData(k)?.length??0)*4,0)+(g.getIndices()?.length??0)*4,0),materials:scene.materials.length,sharedAssets:assets.size,sharedTextures:[...textures].map(([url,t])=>({url,refs:t.refs})),estimatedTextureDecodedBytes:[...textures.values()].reduce((sum,t)=>{const size=t.texture.getSize();return sum+size.width*size.height*4;},0),fetchedDocumentBytes:fetchedBytes})};
}
