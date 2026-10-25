import { describe, it, expect } from 'vitest';
import { crossfadeLoop } from '../tools/remaster/audioLoop';
describe('nondestructive loop overlap', () => {
 it('replaces an artificial discontinuity with original adjacent-sample continuity and no energy hump', () => {
  const data=Float32Array.from({length:1000},(_,i)=>i/999-.5), original=data.slice();
  const output=crossfadeLoop(data,48000), overlap=data.length-output.length;
  expect(overlap).toBe(192);expect(data).toEqual(original);
  expect(Math.abs(output[0]-output.at(-1)!)).toBeLessThan(.002);
  expect(Math.abs(data[0]-data.at(-1)!)).toBe(1);
  expect(output[0]).toBe(data[overlap]);expect(output.at(-1)).toBe(data[overlap-1]);
  expect(Math.max(...output.map(Math.abs))).toBeLessThanOrEqual(.5);
 });
 it('handles tiny buffers without invalid values',()=>{expect(crossfadeLoop(new Float32Array([.2]),48000)).toEqual(new Float32Array([.2]));});
});
