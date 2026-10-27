import {describe,it,expect} from 'vitest';
import {recoverZeroScale,sourceToneGain,applySourceTone} from '../tools/f-remaster/recovery';
describe('source-bound F content recovery',()=>{
 it('uses native per-component zero-to-one fallback without discarding valid scale axes',()=>{
  const source='CreateMeshBuilder,\r\nScaleall, .7,0,0\r\nScale, -1, 2, 3 ; retain mirror\r\n';
  const r=recoverZeroScale(source);expect(r.text).toContain('Scaleall, .7,1,1');expect(r.text).toContain('Scale, -1, 2, 3 ; retain mirror');expect(r.changes).toHaveLength(1);expect(r.changes[0].line).toBe(2);
 });
 it('retains dark baked source lighting without altering texture bindings or transparency',()=>{
  const gain=sourceToneGain([61,53,41],[148,135,115])!;expect(gain.every(v=>v>0&&v<.2)).toBe(true);
  const g={images:[{uri:'saved.png'}],textures:[{source:0}],materials:[{alphaMode:'MASK',alphaCutoff:.5,pbrMetallicRoughness:{baseColorTexture:{index:0},baseColorFactor:[.5,.6,.7,.8]}}]};
  applySourceTone(g,new Map([[0,gain]]));expect(g.materials[0].pbrMetallicRoughness.baseColorFactor[3]).toBe(.8);expect(g.materials[0].alphaMode).toBe('MASK');expect(g.images[0].uri).toBe('saved.png');expect(g.materials[0].pbrMetallicRoughness.baseColorFactor[0]).toBeCloseTo(.5*gain[0]);
  expect(sourceToneGain([174,138,113],[107,102,98])).toBeUndefined();
 });
});
