/** Explicit, approved offline source edits. Original bytes and line identities remain intact. */
import {createHash} from 'node:crypto';
import {decodeLegacy} from '../../src/import/text';
const hash=(value:Uint8Array|string)=>createHash('sha256').update(value).digest('hex');
export interface SourceCorrectionEdit {
 sourceFile:string;sourceSha256:string;line:number;original:string;replacement:string;totalLines:number;reason:string;
}
export interface SourceCorrectionPlan {
 schemaVersion:1;status:'accepted'|'pending-user-decision';scope:'personal-use-local-only';
 userEvidence?:string;edits:SourceCorrectionEdit[];limitations:string[];
}
export interface SourceCorrectionEvidence {
 schemaVersion:1;scope:'personal-use-local-only';planSha256:string;plan:SourceCorrectionPlan;userEvidence:string;
 sourceFile:string;sourceSha256:string;preparedTextSha256:string;edits:SourceCorrectionEdit[];limitations:string[];
}
export function correctSourceText(bytes:Uint8Array,sourceFile:string,plan?:SourceCorrectionPlan):{text:string;correction?:SourceCorrectionEvidence} {
 const text=decodeLegacy(bytes).text;
 if(!plan)return{text};
 if(plan.schemaVersion!==1||plan.status!=='accepted'||plan.scope!=='personal-use-local-only'||!plan.userEvidence?.trim()||!Array.isArray(plan.edits)||!Array.isArray(plan.limitations))throw Error('Source correction plan requires explicit accepted local-use authorization');
 const edits=plan.edits.filter(edit=>edit.sourceFile===sourceFile);if(!edits.length)return{text};
 const sourceSha256=hash(bytes),rows=text.split('\n'),lineCount=rows.length-(text.endsWith('\n')?1:0),seen=new Set<number>();
 for(const edit of edits){
  if(edit.sourceSha256!==sourceSha256)throw Error('Changed source correction input '+sourceFile);
  if(!Number.isInteger(edit.line)||edit.line<1||edit.line>lineCount||edit.totalLines!==lineCount||seen.has(edit.line)||!edit.reason?.trim()||/[\r\n]/.test(edit.original)||/[\r\n]/.test(edit.replacement))throw Error('Invalid source correction anchor '+sourceFile);
  seen.add(edit.line);const old=rows[edit.line-1];
  if(old.replace(/\r$/,'')!==edit.original)throw Error('Changed source correction line '+sourceFile+':'+edit.line);
  rows[edit.line-1]=edit.replacement+(old.endsWith('\r')?'\r':'');
 }
 const prepared=rows.join('\n');
 return{text:prepared,correction:{schemaVersion:1,scope:plan.scope,planSha256:hash(JSON.stringify(plan)),plan,userEvidence:plan.userEvidence,sourceFile,sourceSha256,preparedTextSha256:hash(prepared),edits,limitations:plan.limitations}};
}
