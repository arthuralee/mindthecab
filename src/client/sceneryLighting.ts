import type { AbstractMesh, Light } from '@babylonjs/core';

// Outside Babylon's default mesh mask; retain the default bits for the camera.
const savedSceneryLayer = 0x10000000;
export function markSavedSceneryLight(light:Light){light.includeOnlyWithLayerMask=savedSceneryLayer;}

/** Avoid includedOnlyMeshes: disposing each listed mesh resyncs the whole scene. */
export function configureSceneryLightLayers(legacy: Light, saved: readonly Light[]) {
    legacy.excludeWithLayerMask = savedSceneryLayer;
    for (const light of saved) markSavedSceneryLight(light);
}

export function markSavedScenery(mesh: AbstractMesh) {
    mesh.layerMask |= savedSceneryLayer;
}
