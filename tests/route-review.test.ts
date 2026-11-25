import {it,expect} from 'vitest';
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {sha256} from '../tools/content/saved-inputs';
import {recordRouteReview} from '../tools/remaster/review-route';
const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
function setup(){
 const work=mkdtempSync(path.join(tmpdir(),'route-review-')),base=path.join(work,'base'),prefix='/content/routes/example/',outputs:any[]=[];
 const put=(url:string,bytes:Buffer)=>{const f=path.join(base,'public',url);mkdirSync(path.dirname(f),{recursive:true});writeFileSync(f,bytes);outputs.push({url,bytes:bytes.length,sha256:sha256(bytes)});};
 put(prefix+'assets/original.bin',Buffer.from('immutable runtime'));put(prefix+'service.json',json({operations:'unchanged'}));put(prefix+'approval.json',json({status:'awaiting-user-visual-review'}));put(prefix+'REMASTER.md',Buffer.from('Saved history\n'));
 const manifest={id:'example',kind:'route',schemaVersion:2,variants:{route:{id:'route',serviceUrl:prefix+'service.json',evidence:{'approval.json':prefix+'approval.json'}}},files:[...outputs]};const b=json(manifest);put(prefix+'manifest.json',b);
 writeFileSync(path.join(base,'candidate.json'),json({targetFamily:'example',manifestSha256:sha256(b),outputs}));const review={schemaVersion:1,status:'accepted',sourceManifestSha256:sha256(b),userEvidence:'looks great. upload to prod',date:'2026-11-25'},reviewFile=path.join(work,'review.json');writeFileSync(reviewFile,json(review));return{work,base,review,reviewFile,out:path.join(work,'out'),prefix};
}
it('records explicit acceptance while retaining runtime bytes and historical approvals',()=>{
 const f=setup();try{const r=recordRouteReview(f.base,f.reviewFile,f.out),m=JSON.parse(readFileSync(path.join(f.out,'public',f.prefix,'manifest.json'),'utf8'));expect(r.manifestSha256).not.toBe(r.reviewedManifestSha256);for(const name of ['service.json','assets/original.bin','approval.json'])expect(readFileSync(path.join(f.out,'public',f.prefix,name))).toEqual(readFileSync(path.join(f.base,'public',f.prefix,name)));const url=m.variants.route.evidence['approval.json'];expect(JSON.parse(readFileSync(path.join(f.out,'public',url),'utf8'))).toEqual(f.review);expect(()=>recordRouteReview(f.base,f.reviewFile,f.out)).toThrow('fresh');}finally{rmSync(f.work,{recursive:true,force:true});}
});
it('rejects stale acceptance and modified saved runtime data',()=>{
 const f=setup();try{writeFileSync(f.reviewFile,json({...f.review,sourceManifestSha256:'0'.repeat(64)}));expect(()=>recordRouteReview(f.base,f.reviewFile,f.out)).toThrow('exact saved candidate');writeFileSync(f.reviewFile,json(f.review));writeFileSync(path.join(f.base,'public',f.prefix,'assets/original.bin'),'drift');expect(()=>recordRouteReview(f.base,f.reviewFile,f.out)).toThrow();}finally{rmSync(f.work,{recursive:true,force:true});}
});
