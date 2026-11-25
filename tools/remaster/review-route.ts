/** Record explicit acceptance of a pinned saved route; no artwork or runtime authoring. */
import assert from 'node:assert/strict';
import {constants,cpSync,existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {sha256,pinnedRead} from '../content/saved-inputs';
const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
export function recordRouteReview(base:string,reviewFile:string,destination:string){
 const r=JSON.parse(readFileSync(path.join(base,'candidate.json'),'utf8')),reviewBytes=readFileSync(reviewFile),review=JSON.parse(reviewBytes.toString());
 assert(!existsSync(destination),'Use a fresh reviewed candidate');
 assert(review.schemaVersion===1&&review.status==='accepted'&&review.sourceManifestSha256===r.manifestSha256&&review.userEvidence?.trim()&&review.date?.trim(),'Explicit acceptance must pin the exact saved candidate');
 assert(/^[a-z0-9][a-z0-9_-]*$/.test(r.targetFamily),'Invalid reviewed family');
 const prefix=`/content/routes/${r.targetFamily}/`,outputs=new Map<string,any>();
 for(const pin of r.outputs){assert(pin.url.startsWith(prefix),'Review escaped selected owner');const b=pinnedRead(path.join(base,'public'),pin.url.slice(1),pin);outputs.set(pin.url,pin);}
 const read=(url:string)=>{assert(url.startsWith(prefix));return pinnedRead(path.join(base,'public'),url.slice(1),outputs.get(url));};
 const manifestBytes=read(prefix+'manifest.json');assert.equal(sha256(manifestBytes),r.manifestSha256,'Changed reviewed manifest');const m=JSON.parse(manifestBytes.toString());
 cpSync(base,destination,{recursive:true,mode:constants.COPYFILE_FICLONE});
 const put=(url:string,bytes:Buffer)=>{assert(url.startsWith(prefix));const file=path.join(destination,'public',url);mkdirSync(path.dirname(file),{recursive:true});writeFileSync(file,bytes);outputs.set(url,{url,sha256:sha256(bytes),bytes:bytes.length});return url;};
 const evidence=prefix+'release-review/'+sha256(reviewBytes).slice(0,16)+'/',receipt=put(evidence+'approval.json',reviewBytes);
 for(const v of Object.values(m.variants)as any[]){const prior=v.evidence['approval.json'];if(prior)v.evidence['PRE-RELEASE-APPROVAL-'+r.manifestSha256.slice(0,8)+'.json']=prior;v.evidence['approval.json']=receipt;v.evidence['RELEASE-REVIEW.json']=receipt;}
 put(prefix+'REMASTER.md',Buffer.concat([read(prefix+'REMASTER.md'),Buffer.from(`\n## Accepted saved route release\n\nAccepted ${review.date}: ${review.userEvidence}\n\nExact reviewed appearance manifest: ${r.manifestSha256}. All runtime service/asset bytes are retained. Earlier pending-review notes are historical checkpoints; the current acceptance receipt is RELEASE-REVIEW.json. This acceptance does not rewrite inherited source licences or audio reuse evidence.\n`)]));
 m.files=[...outputs.values()].filter(p=>p.url!==prefix+'manifest.json').sort((a,b)=>a.url.localeCompare(b.url));m.buildId=sha256(json({variants:m.variants,files:m.files})).slice(0,24);put(prefix+'manifest.json',json(m));
 const next={...r,parentTargetManifestSha256:r.manifestSha256,manifestSha256:sha256(json(m)),releaseReview:review,outputs:[...outputs.values()]};writeFileSync(path.join(destination,'candidate.json'),json(next));
 return{candidate:destination,reviewedManifestSha256:r.manifestSha256,manifestSha256:next.manifestSha256};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const[a,b,c]=process.argv.slice(2);assert(a&&b&&c,'Use <saved-candidate> <explicit-review.json> <fresh-reviewed-candidate>');console.log(JSON.stringify(recordRouteReview(a,b,c)));}
