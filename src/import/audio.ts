export interface AudioConversion {
  kind: "empty-pcm-silence";
  sourceFrames: 0;
  runtimeFrames: 1;
  channels: number;
  sampleRateHz: number;
  bitsPerSample: number;
  peak: 0;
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
  if (dataSize !== 0) return {bytes:input};
  if (!format || format.code !== 1 || ![8,16,24,32].includes(format.bits) || format.channels < 1 || format.channels > 8 || format.sampleRate < 8000 || format.sampleRate > 192000 || format.align !== format.channels * format.bits / 8) throw new Error("Unsupported empty WAV format; cannot safely normalize silence");
  const {channels,sampleRate,bits,align}=format;
  const result=new Uint8Array(44+align+(align%2));
  const output=new DataView(result.buffer);
  const writeTag=(offset:number,value:string)=>{for(let i=0;i<value.length;i++)result[offset+i]=value.charCodeAt(i);};
  writeTag(0,"RIFF");output.setUint32(4,result.length-8,true);writeTag(8,"WAVE");writeTag(12,"fmt ");output.setUint32(16,16,true);output.setUint16(20,1,true);output.setUint16(22,channels,true);output.setUint32(24,sampleRate,true);output.setUint32(28,sampleRate*align,true);output.setUint16(32,align,true);output.setUint16(34,bits,true);writeTag(36,"data");output.setUint32(40,align,true);
  if(bits===8)result.fill(128,44,44+align);
  return {bytes:result,conversion:{kind:"empty-pcm-silence",sourceFrames:0,runtimeFrames:1,channels,sampleRateHz:sampleRate,bitsPerSample:bits,peak:0}};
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
