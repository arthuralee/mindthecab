/** Offline-only authoring entry. Runtime never imports the study generators. */
import { calibrateCabMaterials } from './materialRecipe';
import { Engine, Scene, FreeCamera, Vector3 } from '@babylonjs/core';
import { GLTF2Export } from '@babylonjs/serializers/glTF';
import { createArtWorld } from './study/artWorld';
import { createArtCab } from './study/artCab';
import { sampleImportedTrack } from '../../src/import/track';
import type { ImportedService } from '../../src/content/imported';
export async function exportApprovedStudy(options: { movingPlatformDoors?: boolean } = {}) {
 const service: ImportedService = await (await fetch('/content/island-line/service.json')).json();
 const canvas = document.createElement('canvas'); canvas.width=1280; canvas.height=720; document.body.append(canvas);
 const engine = new Engine(canvas); const scene = new Scene(engine);
 const camera = new FreeCamera('offline camera', Vector3.Zero(), scene); scene.activeCamera=camera;
 createArtWorld(scene, d => sampleImportedTrack(service.geometry,d), {offlineMovingDoors:options.movingPlatformDoors}); createArtCab(scene,camera);
 await scene.whenReadyAsync(); scene.render();
 const result: Record<string,string> = {};
 for (const [name,min,max] of [['station',0,6],['tunnel-near',6,13],['tunnel-later',13,21],['cab',-1,-1]] as const) {
  const exported = await GLTF2Export.GLTFAsync(scene,name,{ shouldExportNode(node) {
   if (name==='cab') return node.name.startsWith('art cab /') || node.name==='art/cab';
   if(name==='station'&&node.name.startsWith('art/psd/'))return true;
   const match=/^art\/.*\/section-(\d+)$/.exec(node.name);
   return !!match && Number(match[1])>=min && Number(match[1])<max;
  }, exportWithoutWaitingForScene: false });
  for(const [filename,value] of Object.entries(exported.glTFFiles)) {
   const content=name==='cab'&&filename.endsWith('.gltf')&&typeof value==='string' ? JSON.stringify(calibrateCabMaterials(JSON.parse(value))) : value;
   const blob = typeof content==='string' ? new Blob([content]) : content;
   const bytes = new Uint8Array(await blob.arrayBuffer());
   let binary=''; for(let i=0;i<bytes.length;i+=32768) binary+=String.fromCharCode(...bytes.subarray(i,i+32768));
   result[`${name}/${filename}`]=btoa(binary);
  }
 }
 if(options.movingPlatformDoors) {
  const platformDoors=[426,432,438].map(bay=>{const pose=sampleImportedTrack(service.geometry,bay+1.5);const cp=Math.cos(pose.pitchRadians);return {bayMeters:bay+1.5,leftNode:`art/psd/${bay}/left`,rightNode:`art/psd/${bay}/right`,slideVector:[Math.sin(pose.headingRadians)*cp,Math.sin(pose.pitchRadians),-Math.cos(pose.headingRadians)*cp],travelMeters:1.38,stopMeters:service.serviceStops[0].positionMeters};});
  result['station/world-bindings.json']=btoa(JSON.stringify({platformDoors,coordinateConvention:'glTF parent-local right-handed; left leaf negative, right leaf positive',authorship:'Representative paired-leaf geometric approximation; original static study remains unchanged'}));
 }
 engine.dispose(); canvas.remove(); return result;
}
