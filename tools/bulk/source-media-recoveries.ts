/** Offline decoded-media recovery. Saved files are authoritative; packaging never transcodes. */
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {sha256,pinnedRead,savedName} from '../content/saved-inputs';
export interface SourceMediaRecovery {sourcePath:string;sourceSha256:string;kind:'texture'|'audio';savedRoot:string;name:string;sha256:string;bytes:number;evidence:string;method?:string}
export const sourceMediaRecoveries:SourceMediaRecovery[]=JSON.parse(readFileSync(new URL('./source-media-recoveries.json',import.meta.url),'utf8')).recoveries;
export function recoveredSourceMedia(sourcePath:string,original:Buffer,records=sourceMediaRecoveries):Buffer|undefined{
 const matching=records.filter(r=>r.sourcePath===sourcePath);if(!matching.length)return undefined;if(matching.length!==1)throw Error('Ambiguous saved source media recovery '+sourcePath);
 const r=matching[0];savedName(r.sourcePath);savedName(r.name);if(sha256(original)!==r.sourceSha256)throw Error('Changed source media recovery '+sourcePath);
 if(!r.evidence.trim())throw Error('Missing media recovery evidence');
 return pinnedRead(path.resolve(r.savedRoot),r.name,r);
}
