import {crossfadeLoop} from './audioLoop';
/** Apply the former browser loop treatment once, saving exact float PCM without quantization. */
export function prepareLoopWav(input:Uint8Array):Uint8Array {
  const bytes=Buffer.from(input);
  if(bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WAVE')throw Error('Loop preparation requires a saved PCM WAV');
  let format:{code:number;channels:number;rate:number;bits:number;align:number}|undefined,data:Buffer|undefined;
  for(let offset=12;offset+8<=bytes.length;){const length=bytes.readUInt32LE(offset+4);if(offset+8+length>bytes.length)throw Error('Truncated WAV');const tag=bytes.toString('ascii',offset,offset+4);if(tag==='fmt ')format={code:bytes.readUInt16LE(offset+8),channels:bytes.readUInt16LE(offset+10),rate:bytes.readUInt32LE(offset+12),bits:bytes.readUInt16LE(offset+22),align:bytes.readUInt16LE(offset+20)};if(tag==='data')data=bytes.subarray(offset+8,offset+8+length);offset+=8+length+(length%2);}
  if(!format||!data||![1,3].includes(format.code)||![8,16,24,32].includes(format.bits)||format.align!==format.channels*format.bits/8||data.length%format.align)throw Error('Unsupported loop WAV; preserve source and report conflict');
  const {channels,rate,bits,code,align}=format,frames=data.length/align;
  if(!frames)throw Error('Normalize empty PCM before preparing a loop');
  const decoded=Array.from({length:channels},(_,channel)=>Float32Array.from({length:frames},(_,i)=>{const offset=i*align+channel*bits/8;if(code===3){if(bits!==32)throw Error('Expected float32 WAV');return data!.readFloatLE(offset);}return bits===8?(data![offset]-128)/128:data!.readIntLE(offset,bits/8)/2**(bits-1);}));
  const prepared=decoded.map(channel=>crossfadeLoop(channel,rate));
  const output=Buffer.alloc(44+prepared[0].length*channels*4);output.write('RIFF');output.writeUInt32LE(output.length-8,4);output.write('WAVEfmt ',8);output.writeUInt32LE(16,16);output.writeUInt16LE(3,20);output.writeUInt16LE(channels,22);output.writeUInt32LE(rate,24);output.writeUInt32LE(rate*channels*4,28);output.writeUInt16LE(channels*4,32);output.writeUInt16LE(32,34);output.write('data',36);output.writeUInt32LE(output.length-44,40);
  for(let i=0;i<prepared[0].length;i++)for(let channel=0;channel<channels;channel++)output.writeFloatLE(prepared[channel][i],44+(i*channels+channel)*4);
  return output;
}
