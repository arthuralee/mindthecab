/** Bind hash-pinned saved recordings to shared train roles and finite motor tables. */
import {readFileSync,realpathSync} from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import type {MotorEntry,MotorTableName} from '../../src/import/train';
import {validateAudioEnvironment,type AudioEnvironment} from '../../src/content/audio';
const sha=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex');
interface MotorPoint {speedKmh:number;sample:string;pitch:number;gain:number}
export interface RecordedAudioPolicy {schemaVersion:1;preparedSha256:string;description:string;roles:Record<string,string>;motorSamples:string[];motorCurves:Record<MotorTableName,MotorPoint[]>;outputGain:number;routeAnchors?:{tunnelStartMeters:number;tunnelEndMeters:number};environment?:AudioEnvironment}
export function loadRecordedTrainAudio(directory:string,policyBytes:Buffer) {
 const root=realpathSync(directory),policy=JSON.parse(policyBytes.toString()) as RecordedAudioPolicy,reportBytes=readFileSync(path.join(root,'prepared.json'));
 if(policy.schemaVersion!==1||sha(reportBytes)!==policy.preparedSha256)throw Error('Changed saved audio preparation report');
 const report=JSON.parse(reportBytes.toString());
 if(report.schemaVersion!==1||!Array.isArray(report.clips)||!report.clips.length||!Number.isFinite(policy.outputGain)||policy.outputGain<0||policy.outputGain>1||!Array.isArray(policy.motorSamples))throw Error('Invalid recorded train audio policy');
 const clips=report.clips.map((clip:{id:string;file:string;sha256:string;bytes:number;frames:number})=>{
  if(!/^[a-z0-9][a-z0-9-]*$/.test(clip.id)||clip.file!==clip.id+'.flac')throw Error('Unsafe prepared clip identity');
  const file=realpathSync(path.join(root,clip.file));if(!file.startsWith(root+path.sep))throw Error('Escaped prepared audio');
  const bytes=readFileSync(file);if(bytes.length!==clip.bytes||sha(bytes)!==clip.sha256||bytes.toString('ascii',0,4)!=='fLaC'||bytes.length<42)throw Error('Changed saved recording '+clip.id);
  const info=bytes.readBigUInt64BE(18);if(Number(info>>44n)!==48000||Number((info>>41n)&7n)!==0||Number((info>>36n)&31n)+1!==16||Number(info&0xfffffffffn)!==clip.frames)throw Error('Prepared recording format conflict '+clip.id);
  return {...clip,bytes};
 }) as {id:string;file:string;sha256:string;bytes:Buffer;frames:number}[];
 const byId=new Map(clips.map(c=>[c.id,c]));if(byId.size!==clips.length||new Set(policy.motorSamples).size!==policy.motorSamples.length)throw Error('Duplicate prepared recording');
 const sounds:Record<string,string>={};
 for(const [role,id]of Object.entries(policy.roles)){const clip=byId.get(id);if(!clip)throw Error('Missing sound role recording '+role);sounds[role]=clip.file;}
 policy.motorSamples.forEach((id,i)=>{const clip=byId.get(id);if(!clip)throw Error('Missing motor recording');sounds['motor'+i]=clip.file;});
 const motorTables={} as Record<MotorTableName,MotorEntry[]>;
 for(const table of ['p1','p2','b1','b2'] as const){
  const points=policy.motorCurves[table];if(!Array.isArray(points))throw Error('Missing motor curve '+table);
  if(points.some((p,i)=>![p.speedKmh,p.pitch,p.gain].every(Number.isFinite)||p.speedKmh<0||p.speedKmh>160||p.pitch<.2||p.pitch>3||p.gain<0||p.gain>1.5||!policy.motorSamples.includes(p.sample)||i>0&&p.speedKmh<=points[i-1].speedKmh)||points.length&&points[0].speedKmh!==0)throw Error('Invalid recorded motor curve '+table);
  motorTables[table]=points.length?Array.from({length:801},(_,index)=>{
   const speed=index*.2,right=points.findIndex(p=>p.speedKmh>speed),a=points[right===-1?points.length-1:Math.max(0,right-1)],b=points[right===-1?points.length-1:right];
   const t=a.sample===b.sample&&b.speedKmh>a.speedKmh?Math.max(0,Math.min(1,(speed-a.speedKmh)/(b.speedKmh-a.speedKmh))):0;
   return {sampleIndex:policy.motorSamples.indexOf(a.sample),pitch:a.pitch+(b.pitch-a.pitch)*t,gain:a.gain+(b.gain-a.gain)*t};
  }):[];
 }
 if(policy.environment)validateAudioEnvironment(policy.environment);
 return {clips,sounds,motorTables,policy,provenance:report,reportBytes,sources:[{path:'audio/prepared.json',sha256:sha(reportBytes)},...clips.map(c=>({path:'audio/'+c.file,sha256:c.sha256}))]};
}
