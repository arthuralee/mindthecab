/** Offline-only authoring entry. Runtime never imports the study generators. */
import { calibrateCabMaterials } from './materialRecipe';
import { Engine, Scene, FreeCamera, Vector3 } from '@babylonjs/core';
import { GLTF2Export } from '@babylonjs/serializers/glTF';
import { createArtWorld } from '../client/artWorld';
import { createArtCab } from '../client/artCab';
import { sampleImportedTrack } from '../import/track';
import type { ImportedService } from '../content/imported';
export async function exportApprovedStudy() {
 const service: ImportedService = await (await fetch('/content/island-line/service.json')).json();
 const canvas = document.createElement('canvas'); canvas.width=1280; canvas.height=720; document.body.append(canvas);
 const engine = new Engine(canvas); const scene = new Scene(engine);
 const camera = new FreeCamera('offline camera', Vector3.Zero(), scene); scene.activeCamera=camera;
 createArtWorld(scene, d => sampleImportedTrack(service.geometry,d)); createArtCab(scene,camera);
 await scene.whenReadyAsync(); scene.render();
 const result: Record<string,string> = {};
 for (const [name,min,max] of [['station',0,6],['tunnel-near',6,13],['tunnel-later',13,21],['cab',-1,-1]] as const) {
  const exported = await GLTF2Export.GLTFAsync(scene,name,{ shouldExportNode(node) {
   if (name==='cab') return node.name.startsWith('art cab /') || node.name==='art/cab';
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
 engine.dispose(); canvas.remove(); return result;
}
