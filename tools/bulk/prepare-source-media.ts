/** Explicit one-time decoding of pinned legacy media into saved standard files. */
import {readFileSync,writeFileSync,mkdirSync,existsSync,realpathSync} from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {sharp} from '../f-remaster/surfaces';
import {localRead,sha256} from '../content/saved-inputs';
import {browserAudioDurationSeconds,normalizeBrowserWav} from '../../src/import/audio';
import type {SourceMediaRecovery} from './source-media-recoveries';
export async function prepareSourceMedia(library:string,planFile:string,destination:string){
 library=realpathSync(library);destination=path.resolve(destination);assert(!existsSync(destination),'Use a fresh saved-media directory');
 const pb=readFileSync(planFile),plan=JSON.parse(pb.toString())as {sources:{path:string;sha256:string;kind:'texture'|'audio';evidence:string}[]};
 const records:SourceMediaRecovery[]=[],details:any[]=[];mkdirSync(destination,{recursive:true});
 const ffmpegVersion=plan.sources.some(s=>s.kind==='audio')?execFileSync('ffmpeg',['-version'],{encoding:'utf8'}).split('\n')[0]:null;
 for(const s of plan.sources){
  const original=localRead(library,s.path);assert.equal(sha256(original),s.sha256,'Changed source '+s.path);assert(s.evidence.trim());let output:Buffer,metadata:any;
  if(s.kind==='texture'){output=await sharp(original).png().toBuffer();const m=await sharp(output).metadata();metadata={width:m.width,height:m.height,method:'Sharp first still frame decode; no resize, redraw or appearance treatment'};}
  else{
   assert.equal(s.kind,'audio');const normalized=normalizeBrowserWav(original);
   if(normalized.conversion?.kind==='empty-pcm-silence'){
    output=Buffer.from(normalized.bytes);metadata={...normalized.conversion,outputDurationSeconds:browserAudioDurationSeconds(output),method:'Empty PCM source placeholder retained as one canonical silent frame at the source rate/channels/bit depth; no original samples or recording existed. No replacement recording, gain or resampling.'};
   }else{
   const info=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','a:0','-show_entries','stream=codec_name,sample_rate,channels,duration','-of','json',path.join(library,s.path)],{encoding:'utf8',timeout:30000})).streams[0];assert(info&&['adpcm_ms','adpcm_ima_wav'].includes(info.codec_name),'Explicit legacy ADPCM or empty PCM sources only');
   const args=['-v','error','-nostdin','-i',path.join(library,s.path),'-map','0:a:0','-vn','-c:a','pcm_s16le','-f','wav','pipe:1'];
   const stream=execFileSync('ffmpeg',args,{maxBuffer:64*1024*1024,timeout:30000});
   // Pipes have unknown RIFF/data lengths. Rewrite those two container sizes only.
   output=Buffer.from(stream);assert.equal(output.toString('ascii',0,4),'RIFF');output.writeUInt32LE(output.length-8,4);
   let found=false;for(let offset=12;offset+8<=output.length;){const name=output.toString('ascii',offset,offset+4),size=output.readUInt32LE(offset+4);if(name==='data'){output.writeUInt32LE(output.length-offset-8,offset+4);found=true;break;}offset+=8+size+(size%2);}assert(found,'No decoded PCM data');
   const duration=browserAudioDurationSeconds(output);metadata={source:info,outputDurationSeconds:duration,method:'Complete native-rate/native-channel ADPCM decode to PCM16; no trim, filtering, gain, resampling or sound substitution',command:['ffmpeg',...args]};
   }
  }
  const name=sha256(output)+(s.kind==='texture'?'.png':'.wav');writeFileSync(path.join(destination,name),output);
  const r:SourceMediaRecovery={sourcePath:s.path,sourceSha256:s.sha256,kind:s.kind,savedRoot:path.relative(process.cwd(),destination),name,sha256:sha256(output),bytes:output.length,evidence:s.evidence,method:metadata.method};records.push(r);details.push({...r,metadata});
 }
 const report={schemaVersion:1,planSha256:sha256(pb),toolSha256:sha256(readFileSync(new URL('./prepare-source-media.ts',import.meta.url))),ffmpegVersion,sharpVersion:sharp.versions.sharp,recoveries:records,details};writeFileSync(path.join(destination,'provenance.json'),JSON.stringify(report,null,2)+'\n');return report;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const [library,plan,out]=process.argv.slice(2);assert(library&&plan&&out,'Use <source-library> <pinned-plan> <fresh-saved-directory>');const r=await prepareSourceMedia(library,plan,out);console.log(JSON.stringify({saved:out,resources:r.recoveries.length}));}
