/** Author hash-pinned, explicitly selected recording excerpts; packaging never runs this command. */
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdirSync,readFileSync,writeFileSync,realpathSync,copyFileSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {prepareLoopWav} from '../remaster/prepareAudio';
import {encodeFlacBatch} from '../content/flac-delivery';
const sha=(bytes:Uint8Array)=>createHash('sha256').update(bytes).digest('hex');
interface Source {id:string;file:string;sha256:string;url:string;title:string;author:string;review:string}
interface Clip {id:string;sourceId:string;startSeconds:number;durationSeconds:number;loop:boolean;highpassHz:number;lowpassHz:number;peakDbFS:number;purpose:string}
export interface RecordingClipPlan {schemaVersion:1;sources:Source[];clips:Clip[];limitations:string[]}
export function prepareRecordedClips(inputDirectory:string,planFile:string,outputDirectory:string,cacheDirectory:string) {
 const root=realpathSync(inputDirectory),planBytes=readFileSync(planFile),plan=JSON.parse(planBytes.toString()) as RecordingClipPlan;
 if(plan.schemaVersion!==1||!plan.sources.length||!plan.clips.length||new Set(plan.sources.map(s=>s.id)).size!==plan.sources.length||new Set(plan.clips.map(c=>c.id)).size!==plan.clips.length)throw Error('Invalid recording plan');
 const inputs=new Map(plan.sources.map(source=>{
  if(path.isAbsolute(source.file)||source.file.split(/[\\/]/).includes('..'))throw Error('Unsafe source path');
  const file=realpathSync(path.join(root,source.file));if(!file.startsWith(root+path.sep)||sha(readFileSync(file))!==source.sha256)throw Error('Changed or escaped recording '+source.id);
  return [source.id,{...source,file}];
 }));
 for(const clip of plan.clips)if(!/^[a-z0-9][a-z0-9-]*$/.test(clip.id)||!inputs.has(clip.sourceId)||![clip.startSeconds,clip.durationSeconds,clip.highpassHz,clip.lowpassHz,clip.peakDbFS].every(Number.isFinite)||clip.startSeconds<0||clip.durationSeconds<=0||clip.durationSeconds>60||clip.highpassHz<0||clip.lowpassHz<=clip.highpassHz||clip.lowpassHz>20000||clip.peakDbFS> -1||clip.peakDbFS< -40)throw Error('Invalid clip selection '+clip.id);
 const output=path.resolve(outputDirectory);mkdirSync(output);
 const rate=48000,rows=[];
 for(const clip of plan.clips){
  const source=inputs.get(clip.sourceId)!;
  const pcm=execFileSync('ffmpeg',['-v','error','-nostdin','-i',source.file,'-ss',String(clip.startSeconds),'-t',String(clip.durationSeconds),'-vn','-ac','1','-ar',String(rate),'-af',`highpass=f=${clip.highpassHz},lowpass=f=${clip.lowpassHz}`,'-f','f32le','-'],{maxBuffer:32*1024*1024,timeout:30000});
  if(pcm.length!==Math.round(clip.durationSeconds*rate)*4)throw Error('Clip outside recording '+clip.id);
  let peak=0;for(let offset=0;offset<pcm.length;offset+=4){const v=pcm.readFloatLE(offset);if(!Number.isFinite(v))throw Error('Nonfinite recording');peak=Math.max(peak,Math.abs(v));}
  if(peak<1e-7)throw Error('Silent recording '+clip.id);
  const gain=10**(clip.peakDbFS/20)/peak,frames=pcm.length/4,fade=Math.round(rate*.008);
  for(let i=0;i<frames;i++){const envelope=clip.loop?1:Math.max(0,Math.min(1,i/fade,(frames-1-i)/fade));pcm.writeFloatLE(pcm.readFloatLE(i*4)*gain*envelope,i*4);}
  const wav=Buffer.alloc(44+pcm.length);wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(3,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*4,28);wav.writeUInt16LE(4,32);wav.writeUInt16LE(32,34);wav.write('data',36);wav.writeUInt32LE(pcm.length,40);pcm.copy(wav,44);
  const prepared=clip.loop?Buffer.from(prepareLoopWav(wav)):wav,file=path.join(output,clip.id+'.wav');writeFileSync(file,prepared);
  rows.push({...clip,sourceSha256:source.sha256,inputPeak:peak,gainAppliedDb:20*Math.log10(gain),sampleRateHz:rate,frames:(prepared.length-44)/4,floatFile:file,floatSha256:sha(prepared),floatBytes:prepared.length});
 }
 const encoded=encodeFlacBatch(rows.map(row=>({file:row.floatFile,sha256:row.floatSha256,bytes:row.floatBytes})),cacheDirectory);
 const clips=rows.map(row=>{const result=encoded.find(e=>e.inputSha256===row.floatSha256);if(!result)throw Error('Missing encoded clip');const file=row.id+'.flac';copyFileSync(result.file,path.join(output,file));const {floatFile,...metadata}=row,{file:cacheFile,...encoding}=result;return {...metadata,floatFile:path.basename(floatFile),file,sha256:result.outputSha256,bytes:result.bytes,encoding};});
 for(const input of inputs.values())if(sha(readFileSync(input.file))!==input.sha256)throw Error('Recording changed during authoring');
 const report={schemaVersion:1,planSha256:sha(planBytes),tool:'tools/audio/prepare-recorded-clips.ts',sources:plan.sources,clips,limitations:plan.limitations,reviewStatus:'awaiting-user-listening'};
 writeFileSync(path.join(output,'prepared.json'),JSON.stringify(report,null,2)+'\n');
 return {output,clips:clips.map(c=>({id:c.id,file:c.file,sha256:c.sha256,bytes:c.bytes,frames:c.frames})),reportSha256:sha(readFileSync(path.join(output,'prepared.json')))};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const [input,plan,output,cache]=process.argv.slice(2);if(!input||!plan||!output||!cache)throw Error('Usage: node --import tsx tools/audio/prepare-recorded-clips.ts <recording-root> <plan.json> <new-output-directory> <flac-cache>');console.log(JSON.stringify(prepareRecordedClips(input,plan,output,cache)));}
