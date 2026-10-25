import '@babylonjs/loaders/glTF';
import { Color3, PBRMaterial, SceneLoader, type Scene, type Camera, type AssetContainer } from '@babylonjs/core';
import type { CabDeliveryManifest, RemasteredResource } from '../content/remastered';
import type { CabState } from './cab';
import { artCabReadings, artCabNeedleRadians } from './cabReadings';
import { savedCabControlValue, validateSavedCabControls } from './savedCabControls';

/** Attach a saved dimensional cab to an existing route renderer without replacing its scenery. */
export async function createSavedCab(scene: Scene, camera: Camera, manifest: CabDeliveryManifest, maxBrake = manifest.cab.maxBrakeNotch ?? 3) {
  const resource = manifest.resources[manifest.cab.resourceId];
  if (!resource) throw new Error('Selected delivery is missing its cab resource.');
  async function verified(file: RemasteredResource) {
    const response = await fetch(file.url);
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
    cab = await SceneLoader.LoadAssetContainerAsync('', `data:${JSON.stringify(document)}`, scene, undefined, '.gltf');
    cab.addAllToScene();
  } finally { temporary.forEach(url => URL.revokeObjectURL(url)); }
  for (const root of cab.rootNodes) root.parent = camera;
  for (const light of sceneLights) light.excludedMeshes.push(...cab.meshes);
  for (const light of cab.lights) light.includedOnlyMeshes = cab.meshes;
  function binding(key: string) {
    const node = [...cab.transformNodes, ...cab.meshes].find(node => node.name === manifest.cab.bindings[key]);
    if (node?.rotationQuaternion) { node.rotation.copyFrom(node.rotationQuaternion.toEulerAngles()); node.rotationQuaternion = null; }
    return node;
  }
  const nodes = new Map([...cab.transformNodes, ...cab.meshes].map(node => [node.name, node]));
  const controls = manifest.cab.controls ?? [];
  validateSavedCabControls(controls, new Set(nodes.keys()));
  for (const control of controls) {
    const node = nodes.get(control.node)!;
    if (node.rotationQuaternion) { node.rotation.copyFrom(node.rotationQuaternion.toEulerAngles()); node.rotationQuaternion = null; }
  }
  return {
    setEnabled(enabled: boolean) { for (const root of cab.rootNodes) root.setEnabled(enabled); },
    render(state: CabState) {
      if (controls.length) {
        for (const control of controls) {
          const node = nodes.get(control.node)!;
          const value = savedCabControlValue(control, state, maxBrake);
          if (control.kind === 'rotation') node.rotation[control.axis] = value as number;
          else node.setEnabled(value as boolean);
        }
        return;
      }
      const reading = artCabReadings(state);
      const speed = binding('speedNeedle'); if (speed) speed.rotation.z = -artCabNeedleRadians(reading.speedKmh, 120);
      for (const [key, pressure] of [['brakeNeedle', reading.brakeCylinderKpa], ['reservoirNeedle', reading.mainReservoirKpa]] as const) {
        const needle = binding(key); if (needle) needle.rotation.z = -artCabNeedleRadians(pressure, 1000);
      }
      const handle = binding('handle'); if (handle) handle.rotation.y = -reading.handleRadians;
      for (const [key, active, hex] of [['doorsMaterial', reading.doorsClosed, '#69a942'], ['emergencyMaterial', reading.emergencyBrake, '#ef3825']] as const) {
        const material = cab.materials.find(material => material.name === manifest.cab.bindings[key]);
        if (material instanceof PBRMaterial) {
          material.albedoColor = Color3.FromHexString(active ? hex : key === 'doorsMaterial' ? '#263322' : '#4f1712');
          material.emissiveColor = Color3.FromHexString(active ? hex : '#000000').scale(.4);
        }
      }
      const halfWidth = Math.tan(camera.fov / 2) * scene.getEngine().getAspectRatio(camera) * 1.19;
      const left = binding('leftFrame'), right = binding('rightFrame');
      if (left) left.position.x = -halfWidth + .018;
      if (right) right.position.x = halfWidth - .018;
    },
    resources: () => ({ format: 'saved-dimensional-cab', buildId: manifest.buildId, meshes: cab.meshes.length, images: cab.textures.length, controls: controls.length, instruments: controls.map(control => ({ node: control.node, value: control.kind === 'rotation' ? nodes.get(control.node)!.rotation[control.axis] : nodes.get(control.node)!.isEnabled() })) }),
  };
}
