import {describe,it,expect} from 'vitest';
import {normalizeBrowserWav,browserAudioDurationSeconds} from '../src/import/audio';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {convertRoutes} from '../tools/bulk/routes';

function ima(channels=1,blocks=1,fact?:number){
 const align=channels*8,extra=fact===undefined?0:12,b=Buffer.alloc(48+extra+align*blocks);
 b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(20,16);b.writeUInt16LE(17,20);b.writeUInt16LE(channels,22);b.writeUInt32LE(8000,24);b.writeUInt16LE(align,32);b.writeUInt16LE(4,34);b.writeUInt16LE(2,36);b.writeUInt16LE(9,38);
 if(fact!==undefined){b.write('fact',40);b.writeUInt32LE(4,44);b.writeUInt32LE(fact,48);}
 b.write('data',40+extra);b.writeUInt32LE(align*blocks,44+extra);
 return {b,start:48+extra,align};
}
const samples=(bytes:Uint8Array)=>{const b=Buffer.from(bytes);return Array.from({length:(b.length-44)/2},(_,i)=>b.readInt16LE(44+i*2));};
describe('offline IMA ADPCM WAV decoding',()=>{
 it('decodes a known low-nibble-first vector and retains the input',()=>{
  const {b,start}=ima();b.set([0x10,0x32,0x54,0x76],start+4);const before=Buffer.from(b),r=normalizeBrowserWav(b);
  // Independently checked against FFmpeg adpcm_ima_wav, signed 16-bit output.
  expect(samples(r.bytes)).toEqual([0,0,2,6,12,19,31,52,95]);
  expect(r.conversion).toMatchObject({kind:'ima-adpcm-to-pcm',channels:1,sampleRateHz:8000,sourceFrames:9,runtimeFrames:9,bitsPerSample:16});
  expect(browserAudioDurationSeconds(r.bytes)).toBe(9/8000);expect(b).toEqual(before);expect(normalizeBrowserWav(r.bytes).bytes).toBe(r.bytes);
 });
 it('interleaves stereo channel groups, resets block predictors and clips overflow',()=>{
  const {b,start,align}=ima(2,2);b.writeInt16LE(32760,start);b[start+2]=88;b.writeInt16LE(-32760,start+4);b[start+6]=88;b.fill(0x77,start+8,start+12);b.fill(0xff,start+12,start+16);
  b.writeInt16LE(1234,start+align);b.writeInt16LE(-1234,start+align+4);
  const out=samples(normalizeBrowserWav(b).bytes);expect(out.slice(0,6)).toEqual([32760,-32760,32767,-32768,32767,-32768]);expect(out.slice(18,22)).toEqual([1234,-1234,1234,-1234]);
 });
 it('honors fact frame counts without padding the recording',()=>{
  const {b}=ima(1,1,3),r=normalizeBrowserWav(b);expect(samples(r.bytes)).toHaveLength(3);expect(r.conversion?.runtimeFrames).toBe(3);
 });
 it('rejects invalid indices, block geometry, truncation and impossible fact counts',()=>{
  const {b,start}=ima();b[start+2]=89;expect(()=>normalizeBrowserWav(b)).toThrow('block header');b[start+2]=0;b.writeUInt16LE(10,38);expect(()=>normalizeBrowserWav(b)).toThrow('block layout');
  expect(()=>normalizeBrowserWav(ima().b.subarray(0,53))).toThrow('Truncated');expect(()=>normalizeBrowserWav(ima(1,1,10).b)).toThrow('fact sample count');
 });
 it('imports compressed station recordings into saved PCM assets with source provenance',async()=>{
  const root=mkdtempSync(path.join(os.tmpdir(),'ima-import-'));
  try{
   const library=path.join(root,'library'),output=path.join(root,'converted');mkdirSync(path.join(library,'Sound'),{recursive:true});mkdirSync(path.join(library,'Object'));
   writeFileSync(path.join(library,'Sound/arrival.wav'),ima().b);
   writeFileSync(path.join(library,'route.csv'),'With Track\n0,.Sta Origin;12.0000;12.0030;0;1;0;;arrival.wav;20;100\n0,.Stop 1\n25,.Sta Next;12.0100;12.0130;0;1;0;;;20;100\n25,.Stop 1\n50');
   const [result]=await convertRoutes({library,output,variants:[{id:'route-ima',sourceFile:'route.csv',railwayRoot:'.'}]});
   const asset=result.assets.find(a=>a.kind==='audio');expect(asset).toBeDefined();expect(result.diagnostics.filter(d=>/AUDIO_CONVERSION_FAILED/.test(d.code))).toEqual([]);
   expect(browserAudioDurationSeconds(readFileSync(path.join(output,asset!.files[0].path)))).toBe(9/8000);expect(asset!.sourceFile).toBe('Sound/arrival.wav');
  }finally{rmSync(root,{recursive:true,force:true});}
 });
});
