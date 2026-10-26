import type {AudioConversion} from './audio';

// Standard IMA/DVI 4-bit quantizer tables. WAV stores low nibble first and
// alternates four-byte groups per channel (rather than alternating samples).
const steps = [7,8,9,10,11,12,13,14,16,17,19,21,23,25,28,31,34,37,41,45,50,55,60,66,73,80,88,97,107,118,130,143,157,173,190,209,230,253,279,307,337,371,408,449,494,544,598,658,724,796,876,963,1060,1166,1282,1411,1552,1707,1878,2066,2272,2499,2749,3024,3327,3660,4026,4428,4871,5358,5894,6484,7132,7845,8630,9493,10442,11487,12635,13899,15289,16818,18500,20350,22385,24623,27086,29794,32767];
const indexChanges = [-1,-1,-1,-1,2,4,6,8];

/** Offline decoding only: no resampling, gain adjustment or browser codec dependency. */
export function decodeImaAdpcmWav(input: Uint8Array): {bytes: Uint8Array; conversion: AudioConversion} {
  const b = Buffer.from(input);
  if (b.toString('ascii',0,4)!=='RIFF'||b.toString('ascii',8,12)!=='WAVE') throw Error('Invalid IMA WAV');
  let fmt: Buffer | undefined, data: Buffer | undefined, fact: number | undefined;
  for (let offset=12; offset+8<=b.length;) {
    const size=b.readUInt32LE(offset+4),start=offset+8;
    if (start+size>b.length) throw Error('Truncated IMA WAV chunk');
    const name=b.toString('ascii',offset,offset+4);
    if (name==='fmt ') {if(fmt)throw Error('Duplicate IMA format');fmt=b.subarray(start,start+size);}
    if (name==='data') {if(data)throw Error('Duplicate IMA data');data=b.subarray(start,start+size);}
    if (name==='fact') {if(size<4)throw Error('Truncated IMA fact');fact=b.readUInt32LE(start);}
    offset=start+size+(size%2);
  }
  if (!fmt||fmt.length<20||!data||!data.length) throw Error('Missing IMA WAV format/data');
  const channels=fmt.readUInt16LE(2),sampleRate=fmt.readUInt32LE(4),align=fmt.readUInt16LE(12),samplesPerBlock=fmt.readUInt16LE(18);
  if (fmt.readUInt16LE(0)!==0x11||fmt.readUInt16LE(14)!==4||fmt.readUInt16LE(16)<2||![1,2].includes(channels)||!sampleRate||sampleRate>192000||align<4*channels||(align-4*channels)%(4*channels)!==0||samplesPerBlock!==1+(align-4*channels)*2/channels) throw Error('Unsupported IMA WAV format/block layout');
  let frames=0;
  for(let offset=0;offset<data.length;offset+=align){
    const size=Math.min(align,data.length-offset);
    if(size<4*channels||(size-4*channels)%(4*channels))throw Error('Truncated IMA WAV block');
    frames+=1+(size-4*channels)*2/channels;
  }
  if(fact!==undefined&&(!fact||fact>frames))throw Error('Invalid IMA WAV fact sample count');
  const outputFrames=fact??frames,out=Buffer.alloc(44+outputFrames*channels*2);
  out.write('RIFF');out.writeUInt32LE(out.length-8,4);out.write('WAVEfmt ',8);out.writeUInt32LE(16,16);out.writeUInt16LE(1,20);out.writeUInt16LE(channels,22);out.writeUInt32LE(sampleRate,24);out.writeUInt32LE(sampleRate*channels*2,28);out.writeUInt16LE(channels*2,32);out.writeUInt16LE(16,34);out.write('data',36);out.writeUInt32LE(out.length-44,40);
  let base=0,peak=0;
  const write=(frame:number,channel:number,value:number)=>{if(frame<outputFrames){out.writeInt16LE(value,44+(frame*channels+channel)*2);peak=Math.max(peak,Math.abs(value)/32768);}};
  for(let offset=0;offset<data.length;offset+=align){
    const end=Math.min(offset+align,data.length),predictors:number[]=[],indices:number[]=[];
    for(let c=0;c<channels;c++){
      const header=offset+c*4;predictors[c]=data.readInt16LE(header);indices[c]=data[header+2];
      if(indices[c]>88||data[header+3]!==0)throw Error('Invalid IMA WAV block header');
      write(base,c,predictors[c]);
    }
    let frame=base+1;
    for(let group=offset+channels*4;group<end;group+=channels*4){
      for(let c=0;c<channels;c++)for(let n=0;n<8;n++){
        const nibble=(data[group+c*4+(n>>1)]>>((n%2)*4))&15,step=steps[indices[c]];
        const delta=((2*(nibble&7)+1)*step)>>3;
        predictors[c]=Math.max(-32768,Math.min(32767,predictors[c]+((nibble&8)?-delta:delta)));
        indices[c]=Math.max(0,Math.min(88,indices[c]+indexChanges[nibble&7]));write(frame+n,c,predictors[c]);
      }
      frame+=8;
    }
    base=frame;
  }
  return {bytes:out,conversion:{kind:'ima-adpcm-to-pcm',sourceFrames:outputFrames,runtimeFrames:outputFrames,channels,sampleRateHz:sampleRate,bitsPerSample:16,peak}};
}
