import {expect, it} from 'vitest';
import {Color3, NullEngine, PBRMaterial, Scene, StandardMaterial, type Material} from '@babylonjs/core';
import {savedCabMaterial} from '../src/client/savedCabMaterials';

it('binds a PBR indicator across constructor identities and updates its actual colors',()=>{
 class ReloadedPbr {
  name='art cab / doors proved lens';
  albedoColor=Color3.Black(); emissiveColor=Color3.Black();
  getClassName(){return 'PBRMaterial';}
 }
 const indicator=new ReloadedPbr();
 expect(indicator instanceof PBRMaterial).toBe(false);
 const bound=savedCabMaterial([indicator as unknown as Material],indicator.name);
 bound.albedoColor=Color3.Green();bound.emissiveColor=Color3.Green().scale(.2);
 expect(indicator.albedoColor.asArray()).toEqual([0,1,0]);
 expect(indicator.emissiveColor.asArray()).toEqual([0,.2,0]);
});
it('still rejects absent, duplicate and wrong-kind material targets',()=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 try {
  const pbr=new PBRMaterial('lens',scene),other=new StandardMaterial('wrong-kind',scene);
  expect(savedCabMaterial([pbr],'lens')).toBe(pbr);
  expect(()=>savedCabMaterial([],'lens')).toThrow('0 matches');
  expect(()=>savedCabMaterial([pbr,pbr],'lens')).toThrow('2 matches');
  expect(()=>savedCabMaterial([other],'wrong-kind')).toThrow('not PBR');
 } finally {scene.dispose();engine.dispose();}
});
