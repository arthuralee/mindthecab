import {decodeImaAdpcmWav} from './imaAdpcm';

export interface AudioConversion {
  kind: "empty-pcm-silence" | "ima-adpcm-to-pcm";
  sourceFrames: number;
  runtimeFrames: number;
  channels: number;
  sampleRateHz: number;
  bitsPerSample: number;
  peak: number;
  sourceDataChunkMissing?: true;
}
/** Browsers reject zero-frame WAVs. Preserve an empty PCM sample's silence with
 * exactly one silent frame in a canonical RIFF; never resample or adjust gain. */
export function normalizeBrowserWav(input: Uint8Array): { bytes: Uint8Array; conversion?: AudioConversion } {
  const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
  const tag = (offset: number) => String.fromCharCode(...input.subarray(offset, offset + 4));
  if (input.length < 12 || tag(0) !== "RIFF" || tag(8) !== "WAVE") return { bytes: input };
  let format: {code:number; channels:number; sampleRate:number; bits:number; align:number} | undefined;
  let dataSize: number | undefined;
  for (let offset = 12; offset + 8 <= input.length;) {
    const size = view.getUint32(offset + 4, true);
    if (offset + 8 + size > input.length) throw new Error("Truncated WAV chunk");
    if (tag(offset) === "fmt " && size >= 16) format = {code:view.getUint16(offset+8,true),channels:view.getUint16(offset+10,true),sampleRate:view.getUint32(offset+12,true),align:view.getUint16(offset+20,true),bits:view.getUint16(offset+22,true)};
    if (tag(offset) === "data") dataSize = size;
    offset += 8 + size + (size % 2);
  }
  if (format?.code === 0x11) return decodeImaAdpcmWav(input);
  const headerOnly = dataSize === undefined && input.length === 36 && tag(12) === 'fmt ' && view.getUint32(16,true) === 16 && view.getUint32(4,true) === 28;
  if (dataSize !== 0 && !headerOnly) return {bytes:input};
  if (!format || format.code !== 1 || ![8,16,24,32].includes(format.bits) || format.channels < 1 || format.channels > 8 || format.sampleRate < 8000 || format.sampleRate > 192000 || format.align !== format.channels * format.bits / 8) throw new Error("Unsupported empty WAV format; cannot safely normalize silence");
  const {channels,sampleRate,bits,align}=format;
  const result=new Uint8Array(44+align+(align%2));
  const output=new DataView(result.buffer);
  const writeTag=(offset:number,value:string)=>{for(let i=0;i<value.length;i++)result[offset+i]=value.charCodeAt(i);};
  writeTag(0,"RIFF");output.setUint32(4,result.length-8,true);writeTag(8,"WAVE");writeTag(12,"fmt ");output.setUint32(16,16,true);output.setUint16(20,1,true);output.setUint16(22,channels,true);output.setUint32(24,sampleRate,true);output.setUint32(28,sampleRate*align,true);output.setUint16(32,align,true);output.setUint16(34,bits,true);writeTag(36,"data");output.setUint32(40,align,true);
  if(bits===8)result.fill(128,44,44+align);
  return {bytes:result,conversion:{kind:"empty-pcm-silence",sourceFrames:0,runtimeFrames:1,channels,sampleRateHz:sampleRate,bitsPerSample:bits,peak:0,...(headerOnly?{sourceDataChunkMissing:true as const}:{})}};
}

/** Exact PCM RIFF duration for source station-cue scheduling. */
export function wavDurationSeconds(input: Uint8Array): number {
  const bytes=Buffer.from(input);
  if(bytes.length<12||bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WAVE')throw new Error('Station cue must be a PCM WAV');
  let rate:number|undefined,size:number|undefined;
  for(let offset=12;offset+8<=bytes.length;) {
    const length=bytes.readUInt32LE(offset+4),name=bytes.toString('ascii',offset,offset+4);
    if(offset+8+length>bytes.length)throw new Error('Truncated station WAV');
    if(name==='fmt '&&length>=16) {
      if(bytes.readUInt16LE(offset+8)!==1)throw new Error('Station cue must use PCM');
      rate=bytes.readUInt32LE(offset+16);
    }
    if(name==='data')size=length;
    offset+=8+length+(length%2);
  }
  if(!rate||size===undefined)throw new Error('Missing station WAV format/data');
  return size/rate;
}

/** Exact FLAC STREAMINFO or MPEG Layer III frame duration, without executing a codec. */
export function browserAudioDurationSeconds(input:Uint8Array):number {
 const bytes=Buffer.from(input);
 if(bytes.toString('ascii',0,4)==='RIFF')return wavDurationSeconds(input);
 if(bytes.toString('ascii',0,4)==='fLaC'){
  if(bytes.length<42||(bytes[4]&127)!==0||bytes.readUIntBE(5,3)!==34)throw Error('Missing FLAC STREAMINFO');
  const packed=bytes.readBigUInt64BE(18),rate=Number(packed>>44n),samples=Number(packed&0xfffffffffn);
  if(!rate||!samples)throw Error('Invalid FLAC sample count/rate');return samples/rate;
 }
 let offset=0,duration=0,frames=0;
 if(bytes.toString('ascii',0,3)==='ID3'){
  if(bytes.length<10||[6,7,8,9].some(i=>bytes[i]>127))throw Error('Invalid MP3 ID3 header');
  offset=10+((bytes[6]<<21)|(bytes[7]<<14)|(bytes[8]<<7)|bytes[9])+((bytes[5]&16)?10:0);
 }
 while(offset+4<=bytes.length){
  if(bytes.toString('ascii',offset,offset+3)==='TAG')break;
  const header=bytes.readUInt32BE(offset),version=(header>>>19)&3,layer=(header>>>17)&3,index=(header>>>12)&15,sampling=(header>>>10)&3;
  if((header>>>21)!==2047||version===1||layer!==1||index===0||index===15||sampling===3)throw Error('Invalid MP3 frame');
  const rates=[44100,48000,32000],rate=rates[sampling]/(version===3?1:version===2?2:4);
  const bitrate=(version===3?[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320]:[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160])[index]*1000;
  const size=Math.floor((version===3?144:72)*bitrate/rate)+((header>>>9)&1);
  if(offset+size>bytes.length)throw Error('Truncated MP3 frame');duration+=(version===3?1152:576)/rate;frames++;offset+=size;
 }
 if(!frames)throw Error('Unsupported browser audio format');return duration;
}
