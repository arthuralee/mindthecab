import {expect, it} from 'vitest';
import {NullEngine, Scene, SceneLoader} from '@babylonjs/core';
import {loadGltfContainer} from '../src/client/gltfLoader';

it('loads glTF through its own registered factory even when the active registry has a generic loader', async()=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 // Recreate the wrong-format fallback behind the reported "unknown Materials" failure.
 const generic=SceneLoader.GetPluginForExtension('.babylon')!;
 SceneLoader.RegisterPlugin({...generic,extensions:'.gltf'});
 try {
  const container=await loadGltfContainer({asset:{version:'2.0'},scenes:[{nodes:[0]}],scene:0,nodes:[{name:'saved cab root'}]},scene);
  expect(container.transformNodes.some(node=>node.name==='saved cab root')).toBe(true);
  expect(SceneLoader.GetPluginForExtension('.gltf')?.name).toBe('gltf');
  container.dispose();
 } finally {scene.dispose();engine.dispose();}
});
