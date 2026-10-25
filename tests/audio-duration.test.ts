import {describe,it,expect} from 'vitest';
import {browserAudioDurationSeconds} from '../src/import/audio';
describe('browser source audio metadata',()=>{
 it('reads exact FLAC duration from STREAMINFO without changing recordings',()=>{
  const bytes=Buffer.alloc(42);bytes.write('fLaC');bytes[4]=128;bytes.writeUIntBE(34,5,3);bytes.writeBigUInt64BE((44100n<<44n)|88200n,18);expect(browserAudioDurationSeconds(bytes)).toBe(2);
 });
 it('sums MPEG Layer III frames for deterministic station cue duration',()=>{
  const frame=Buffer.alloc(417);frame.writeUInt32BE(0xfffb9000,0);expect(browserAudioDurationSeconds(Buffer.concat([frame,frame]))).toBeCloseTo(2304/44100);
  expect(()=>browserAudioDurationSeconds(frame.subarray(0,20))).toThrow('Truncated MP3');
 });
});
