import {SceneLoader, type Scene} from '@babylonjs/core';
import {GLTFFileLoader} from '@babylonjs/loaders/glTF';

/** Register against the loader we call, including after Vite refreshes its module graph. */
export function loadGltfContainer(document: unknown, scene: Scene) {
 SceneLoader.RegisterPlugin(new GLTFFileLoader());
 return SceneLoader.LoadAssetContainerAsync('', `data:${JSON.stringify(document)}`, scene, undefined, '.gltf');
}
