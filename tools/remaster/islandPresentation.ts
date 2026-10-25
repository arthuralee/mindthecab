import type {ScenerySettings} from '../../src/content/scenery';
import type {AudioEnvironment} from '../../src/content/audio';
import type {SavedCabControl, SavedDeliveryManifest} from '../../src/content/delivery';

/** Preserve the saved candidate's former presentation settings as authored package data. */
export function islandScenery(delivery:Pick<SavedDeliveryManifest,'worldBindings'|'chunks'>):ScenerySettings {
  const stations=delivery.worldBindings?.stations;
  if(!stations?.length)throw new Error('Island presentation migration requires saved source-layout station bindings; historical concept must be explicitly authored first');
  return {clearColor:[.025,.033,.028],farClipMeters:100,fog:{density:.011,color:[.025,.033,.028]},textureFiltering:delivery.worldBindings?.imageTreatment,
    lighting:{direction:[.3,1,-.2],diffuse:[.82,.79,.68],ground:[.06,.065,.06],default:{ambient:.085,pointIntensity:5,pointColor:[1,.94,.85],lateralMeters:0},
      zones:stations.map(station=>({id:station.id,name:station.name,startMeters:station.startMeters,endMeters:station.endMeters,ambient:.48,pointIntensity:24,pointColor:[1,.87,.66],lateralMeters:(station.side??1)*3.2})),
      rig:{offsetsMeters:[0,13,34],heightMeters:3.7,rangeMeters:22,startMeters:delivery.chunks[0].startMeters+2,endMeters:delivery.chunks.at(-1)!.endMeters-4}}};
}
export const islandAudioEnvironment:AudioEnvironment={reflection:{delaySeconds:.073,lowpassHz:2400},keyframes:[
  {positionMeters:390,reflectionGain:0,motorGain:1,runningGain:1},
  {positionMeters:410,reflectionGain:.045,motorGain:.92,runningGain:.82},
  {positionMeters:505,reflectionGain:.045,motorGain:.92,runningGain:.82},
  {positionMeters:535,reflectionGain:.13,motorGain:.92,runningGain:.9},
  {positionMeters:850,reflectionGain:.13,motorGain:.92,runningGain:.9},
  {positionMeters:870,reflectionGain:0,motorGain:1,runningGain:1},
]};
export function islandCabControls(bindings:Record<string,string>):SavedCabControl[]{
  const deg=Math.PI/180;
  const rotation=(node:string,subject:any,maximum:number):SavedCabControl=>({kind:'rotation',node:bindings[node],subject,axis:'z',minimum:0,maximum,initialRadians:-130*deg,finalRadians:130*deg,clamp:true});
  const rgb=(hex:string):[number,number,number]=>[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16)/255) as [number,number,number];
  return [rotation('speedNeedle',{kind:'speed',unit:'km/h'},120),rotation('brakeNeedle',{kind:'pressure',circuit:'brake-cylinder'},1000),rotation('reservoirNeedle',{kind:'pressure',circuit:'main-reservoir'},1000),
    {kind:'rotation',node:bindings.handle,subject:{kind:'controller'},axis:'y',minimum:-4,maximum:3,initialRadians:68*deg,finalRadians:-54*deg,stops:[{value:-4,radians:68*deg},{value:-3,radians:54*deg},{value:3,radians:-54*deg}]},
    {kind:'material',node:bindings.doorsMaterial,subject:{kind:'doors',state:'closed'},active:rgb('69a942'),inactive:rgb('263322'),emissiveScale:.4},
    {kind:'material',node:bindings.emergencyMaterial,subject:{kind:'emergency'},active:rgb('ef3825'),inactive:rgb('4f1712'),emissiveScale:.4},
    {kind:'viewport-position',node:bindings.leftFrame,side:-1,depthMeters:1.19,insetMeters:.018},
    {kind:'viewport-position',node:bindings.rightFrame,side:1,depthMeters:1.19,insetMeters:.018}];
}
