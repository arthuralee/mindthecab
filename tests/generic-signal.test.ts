import {it,expect} from 'vitest';
import {NullEngine,Scene} from '@babylonjs/core';
import {createGenericSignalHead} from '../src/client/genericSignal';
it('places a disclosed native fallback head at track pose and switches restrictive aspects',()=>{
 const engine=new NullEngine();const scene=new Scene(engine);
 const head=createGenericSignalHead(scene,{id:'native',positionMeters:100,clearAspect:4},{position:{x:10,y:2,z:100},headingRadians:0,pitchRadians:0,curvaturePerMeter:0,gradient:0} as any);
 expect(head.root.position.asArray()).toEqual([12.5,5,100]);
 const enabled=()=>head.root.getChildMeshes().filter(mesh=>mesh.isEnabled()).map(mesh=>mesh.name.split('/').at(-1));
 expect(enabled()).toContain('red');expect(enabled()).not.toContain('green');
 head.update({aspect:'clear',sourceAspect:2});expect(enabled()).toContain('yellow');expect(enabled()).not.toContain('red');
 head.update({aspect:'clear',sourceAspect:4});expect(enabled()).toContain('green');expect(enabled()).not.toContain('yellow');
 head.update({aspect:'clear',sourceAspect:4},false);expect(head.root.isEnabled()).toBe(false);
 scene.dispose();engine.dispose();
});
