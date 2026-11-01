import {it,expect} from 'vitest';
import {NullEngine,Scene} from '@babylonjs/core';
import {createGenericSignalHead} from '../src/client/genericSignal';
it('honors a source compatibility head pose on curved-track orientation',()=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 const head=createGenericSignalHead(scene,{id:'source',positionMeters:100,clearAspect:4,genericPosition:{xMeters:-2,yMeters:4.8,yawRadians:.2,pitchRadians:.1,rollRadians:.3}},
  {position:{x:10,y:2,z:100},headingRadians:Math.PI/2} as any);
 expect(head.root.position.x).toBeCloseTo(10);expect(head.root.position.y).toBeCloseTo(6.8);expect(head.root.position.z).toBeCloseTo(102);
 expect(head.root.rotation.asArray()).toEqual([.1,Math.PI/2+.2,.3]);scene.dispose();engine.dispose();
});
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
