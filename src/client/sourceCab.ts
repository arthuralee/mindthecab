import '@babylonjs/loaders/glTF';
import {SceneLoader,TransformNode,Quaternion,Vector3,PBRMaterial,Constants,type Scene,type Camera,type AssetContainer} from '@babylonjs/core';
import {validateAnimatedCab,type AnimatedCab,type AnimatedCabPart,type CabMotion} from '../content/cab';
import type {ImportedService} from '../content/imported';
import type {CabState} from './cab';
import {contentDependencyUrl,contentUrl} from './contentTransport';
import{createCabLighting}from'./cabLighting';
import{createCabMaterialLighting}from'./cabMaterialLighting';
export function sourceCabMotion(motion:CabMotion,state:CabState){
 if(motion.kind==='constant')return motion.value;
 if(motion.kind==='handle')return state.powerNotch>=1?-1.4-.3*state.powerNotch:-1.4+.3*state.brakeNotch;
 return motion.offset+motion.factor*(motion.subject==='speed'?Math.abs(state.speedMps):motion.subject==='bc'?state.brakeCylinderPressurePa:state.mainReservoirPressurePa);
}
export function sourceCabOffset(eye:{xMeters:number;yMeters:number;zMeters:number},carLength:number):[number,number,number]{return [-eye.xMeters,-eye.yMeters,-(carLength/2+eye.zMeters)];}
/** Saved source meshes remain in train coordinates, relative to the native driver eye. */
export async function createSourceCab(scene:Scene,camera:Camera,service:ImportedService,cab:AnimatedCab,eye:{xMeters:number;yMeters:number;zMeters:number},carLength:number,cameraPitchRadians=0){
 validateAnimatedCab(cab,service.assets);
 const driver=new TransformNode('source cab driver frame',scene);driver.parent=camera;driver.rotation.x=-cameraPitchRadians;
 const root=new TransformNode('source animated cab',scene);root.parent=driver;
 root.position.set(...sourceCabOffset(cab.driverEye??eye,cab.carLengthMeters??carLength));
 const parts:{part:AnimatedCabPart;pivot:TransformNode;states:(AssetContainer|null)[]}[]=[];
 const protectedMaterials=new Set<PBRMaterial>();
 for(const part of cab.parts){
  const pivot=new TransformNode('source cab part',scene);pivot.parent=root;pivot.position.set(...part.position);
  const states=[];
  for(const id of part.states){
   if(id===null){states.push(null);continue;}
   const asset=service.assets[id];if(!asset||asset.kind!=='mesh')throw new Error('Missing source cab mesh '+id);
   const response=await fetch(contentUrl(asset.url));if(!response.ok)throw new Error('Source cab HTTP '+response.status);
   const document=await response.json().catch(error=>{throw new Error(`Source cab mesh ${asset.url}: ${String(error)}`);});
   for(const resource of [...(document.images??[]),...(document.buffers??[])])if(resource.uri)resource.uri=contentDependencyUrl(resource.uri,asset.url);
   const container=await SceneLoader.LoadAssetContainerAsync('',`data:${JSON.stringify(document)}`,scene,undefined,'.gltf');container.addAllToScene();
   for(const material of container.materials)if(material instanceof PBRMaterial){material.unlit=true;if(material.metadata?.gltf?.extras?.sourceBlendMode==='additive'){material.alphaMode=Constants.ALPHA_ADD;material.transparencyMode=PBRMaterial.PBRMATERIAL_ALPHABLEND;material.disableDepthWrite=true;}}
   if(part.state!=='constant')for(const material of container.materials)if(material instanceof PBRMaterial)protectedMaterials.add(material);
   for(const node of container.rootNodes)node.parent=pivot;
   for(const mesh of container.meshes){mesh.renderingGroupId=2;mesh.isPickable=false;}
   states.push(container);
  }
  parts.push({part,pivot,states});
 }
 scene.setRenderingAutoClearDepthStencil(2,true,true,true);
 const lighting=createCabLighting(service.brightnessEvents,service.scenery?.lighting),exposure=createCabMaterialLighting(parts.flatMap(p=>p.states.flatMap(s=>s?.materials??[])),[],protectedMaterials);
 return {
  setEnabled(enabled:boolean){root.setEnabled(enabled);},
  render(state:CabState,distanceMeters=service.scenario.startPositionMeters){exposure.update(lighting.update(distanceMeters));for(const {part,pivot,states} of parts){
   let rotation=Quaternion.Identity();
   for(const turn of part.rotations)rotation=rotation.multiply(Quaternion.RotationAxis(Vector3.FromArray(turn.axis),sourceCabMotion(turn.motion,state)));
   pivot.rotationQuaternion=rotation;
   const active=part.state==='constant'?0:part.state==='closed'?Number(!state.doorsOpen):Number(state.doorsOpen&&(state.doorSide===undefined||state.doorSide==='both'||state.doorSide===(part.state==='left-open'?'left':'right')));
   states.forEach((container,index)=>container?.rootNodes.forEach(node=>node.setEnabled(index===active)));
  }},
  resources:()=>({format:'source-animated-cab',parts:parts.length,meshStates:parts.reduce((n,p)=>n+p.states.length,0),limitations:cab.limitations,...lighting.resources(),...exposure.resources()}),
 };
}
