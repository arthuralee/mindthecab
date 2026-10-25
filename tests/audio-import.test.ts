import {describe,it,expect} from 'vitest';
import {normalizeBrowserWav} from '../src/import/audio';
describe('browser WAV compatibility',()=>{
 it('replaces empty legacy PCM with one canonical silent frame and preserves provenance',()=>{
  // Source shape: malformed legacy fmt extension length, fact, zero-size data.
  const source=new Uint8Array(58),v=new DataView(source.buffer);
  const tag=(o:number,s:string)=>{for(let i=0;i<s.length;i++)source[o+i]=s.charCodeAt(i);};
  tag(0,'RIFF');v.setUint32(4,50,true);tag(8,'WAVE');tag(12,'fmt ');v.setUint32(16,18,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,22050,true);v.setUint32(28,22050,true);v.setUint16(32,1,true);v.setUint16(34,8,true);v.setUint16(36,40,true);tag(38,'fact');v.setUint32(42,4,true);tag(50,'data');
  const result=normalizeBrowserWav(source),out=new DataView(result.bytes.buffer);
  expect(result.conversion).toEqual({kind:'empty-pcm-silence',sourceFrames:0,runtimeFrames:1,channels:1,sampleRateHz:22050,bitsPerSample:8,peak:0});
  expect(result.bytes.length).toBe(46);expect(out.getUint32(16,true)).toBe(16);expect(out.getUint32(40,true)).toBe(1);expect(result.bytes[44]).toBe(128);
  expect(v.getUint32(54,true)).toBe(0);
  expect(normalizeBrowserWav(result.bytes).bytes).toBe(result.bytes);
 });
 it('does not rewrite populated WAV or arbitrary bytes',()=>{const source=new Uint8Array([1,2,3]);expect(normalizeBrowserWav(source)).toEqual({bytes:source});});
});
