import {Scene,TransformNode,MeshBuilder,StandardMaterial,Color3} from '@babylonjs/core';
import type {RouteSignalDefinition,RouteSignalState} from '../core/routeSignals';
import type {TrackSample} from '../core/contracts';
/** Explicit fallback for native built-in heads absent from legacy source packages. */
export function createGenericSignalHead(scene:Scene,definition:RouteSignalDefinition,pose:TrackSample){
 const root=new TransformNode(`generic-native-signal/${definition.id}`,scene);
 const position=definition.genericPosition;
 const x=position?.xMeters??2.5,y=position?.yMeters??3;
 root.position.set(pose.position.x+Math.cos(pose.headingRadians)*x,pose.position.y+y,pose.position.z-Math.sin(pose.headingRadians)*x);
 root.rotation.set(position?.pitchRadians??0,pose.headingRadians+(position?.yawRadians??0),position?.rollRadians??0);
 const dark=new StandardMaterial(`${root.name}/housing`,scene);dark.diffuseColor=new Color3(.025,.025,.025);dark.disableLighting=true;dark.emissiveColor=dark.diffuseColor;
 const housing=MeshBuilder.CreateBox(`${root.name}/housing`,{width:.45,height:1.15,depth:.18},scene);housing.parent=root;housing.material=dark;
 const bulbs=['red','yellow','green'].map((color,index)=>{
  const material=new StandardMaterial(`${root.name}/${color}`,scene);material.disableLighting=true;material.emissiveColor=Color3.FromHexString(['#ff2418','#ffd21c','#22ff64'][index]);
  const bulb=MeshBuilder.CreateSphere(`${root.name}/${color}`,{diameter:.26,segments:8},scene);bulb.parent=root;bulb.position.set(0,.36-index*.36,-.13);bulb.material=material;return bulb;
 });
 const update=(state:Pick<RouteSignalState,'aspect'|'sourceAspect'>|undefined,visible=true)=>{
  root.setEnabled(visible);const index=!state||state.aspect==='stop'?0:state.sourceAspect<definition.clearAspect?1:2;
  bulbs.forEach((bulb,number)=>bulb.setEnabled(number===index));
 };
 update(undefined);
 return {root,update};
}
