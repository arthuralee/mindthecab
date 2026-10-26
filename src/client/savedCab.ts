import { Color3, type PBRMaterial, type Scene, type Camera, type AssetContainer } from '@babylonjs/core';
import {loadGltfContainer} from './gltfLoader';
import type { CabDeliveryManifest, DeliveryResource } from '../content/delivery';
import type { CabState } from './cab';
import { savedCabControlValue, validateSavedCabControls } from './savedCabControls';
import {savedCabMaterial} from './savedCabMaterials';
import {contentUrl} from './contentTransport';
import{createCabLighting}from'./cabLighting';
import{createCabMaterialLighting}from'./cabMaterialLighting';
import type{BrightnessEvent}from'../content/brightness';
import type{ScenerySettings}from'../content/scenery';

/** Attach a saved dimensional cab to an existing route renderer without replacing its scenery. */
export async function createSavedCab(scene: Scene, camera: Camera, manifest: CabDeliveryManifest, maxBrake = manifest.cab.maxBrakeNotch ?? 3,brightnessEvents:readonly BrightnessEvent[]=[],environment?:ScenerySettings['lighting']) {
  const resource = manifest.resources[manifest.cab.resourceId];
  if (!resource) throw new Error('Selected delivery is missing its cab resource.');
  async function verified(file: DeliveryResource) {
    const response = await fetch(contentUrl(file.url));
    if (!response.ok) throw new Error(`${file.url}: HTTP ${response.status}`);
    const bytes = await response.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const hash = [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
    if (hash !== file.sha256) throw new Error(`Pinned cab content hash mismatch: ${file.url}`);
    return bytes;
  }
  const document = JSON.parse(new TextDecoder().decode(await verified(resource)));
  const temporary: string[] = [];
  const sceneLights = [...scene.lights];
  let cab: AssetContainer;
  try {
    for (const dependency of [...(document.images ?? []), ...(document.buffers ?? [])]) {
      if (!dependency.uri) continue;
      const url = new URL(dependency.uri, new URL(resource.url, location.href));
      const file = Object.values(manifest.resources).find(item => new URL(item.url, location.href).href === url.href);
      if (!file) throw new Error(`Unpinned cab dependency: ${url.href}`);
      const objectUrl = URL.createObjectURL(new Blob([await verified(file)], { type: file.kind === 'texture' ? 'image/png' : 'application/octet-stream' }));
      temporary.push(objectUrl); dependency.uri = objectUrl;
    }
    cab = await loadGltfContainer(document, scene);
    cab.addAllToScene();
  } finally { temporary.forEach(url => URL.revokeObjectURL(url)); }
  for (const root of cab.rootNodes) root.parent = camera;
  for (const light of sceneLights) light.excludedMeshes.push(...cab.meshes);
  for (const light of cab.lights) light.includedOnlyMeshes = cab.meshes;
  const nodes = new Map([...cab.transformNodes, ...cab.meshes].map(node => [node.name, node]));
  const controls = manifest.cab.controls ?? [];
  validateSavedCabControls(controls, new Set([...nodes.keys(),...cab.materials.map(material=>material.name)]));
  const materials = new Map<string, PBRMaterial>();
  for(const control of controls){
    if(control.kind==='material'){materials.set(control.node,savedCabMaterial(cab.materials,control.node));continue;}
    const matches=[...cab.transformNodes,...cab.meshes].filter(node=>node.name===control.node);
    if(matches.length!==1)throw new Error(`Missing or ambiguous saved cab control target: ${control.node}`);
  }
  for (const control of controls) {
    if(control.kind!=='rotation')continue;
    const node = nodes.get(control.node)!;
    if (node.rotationQuaternion) { node.rotation.copyFrom(node.rotationQuaternion.toEulerAngles()); node.rotationQuaternion = null; }
  }
  const lighting=createCabLighting(brightnessEvents,environment),exposure=createCabMaterialLighting(cab.materials,cab.lights,new Set(materials.values()));
  return {
    setEnabled(enabled: boolean) { for (const root of cab.rootNodes) root.setEnabled(enabled); },
    render(state: CabState,distanceMeters=0) {
      exposure.update(lighting.update(distanceMeters));
      for(const control of controls){
        if(control.kind==='viewport-position'){
          const halfWidth=Math.tan(camera.fov/2)*scene.getEngine().getAspectRatio(camera)*control.depthMeters;
          nodes.get(control.node)!.position.x=control.side*(halfWidth-control.insetMeters);continue;
        }
        const value=savedCabControlValue(control,state,maxBrake);
        if(control.kind==='material'){
          const material=materials.get(control.node)!;
          material.albedoColor=Color3.FromArray(value?control.active:control.inactive);
          material.emissiveColor=value?Color3.FromArray(control.active).scale(control.emissiveScale):Color3.Black();
        }else if(control.kind==='rotation')nodes.get(control.node)!.rotation[control.axis]=value as number;
        else nodes.get(control.node)!.setEnabled(value as boolean);
      }
    },
    resources: () => ({ format: 'saved-dimensional-cab', buildId: manifest.buildId, meshes: cab.meshes.length, images: cab.textures.length, controls: controls.length,...lighting.resources(),...exposure.resources(), instruments: controls.map(control => ({ node: control.node, value: control.kind === 'rotation' ? nodes.get(control.node)!.rotation[control.axis] : control.kind==='material' ? materials.get(control.node)!.albedoColor.asArray() : control.kind==='viewport-position'?nodes.get(control.node)!.position.x:nodes.get(control.node)!.isEnabled() })) }),
  };
}
