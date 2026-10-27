import {afterEach,expect,it} from 'vitest';
import {cpSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {retainSavedGround,groundPrefix as prefix} from '../tools/f-remaster/ground';
const roots:string[]=[];afterEach(()=>{for(const root of roots.splice(0))rmSync(root,{recursive:true,force:true});});const sha=(b:Buffer)=>createHash('sha256').update(b).digest('hex');
function fixture(){const root=mkdtempSync(path.join(tmpdir(),'ground-retained-'));roots.push(root);const source=path.join(root,'source'),stage=path.join(root,'stage'),candidate=path.join(root,'current-candidate'),pins:any[]=[];mkdirSync(candidate);const put=(url:string,body:any)=>{const b=Buffer.from(JSON.stringify(body));mkdirSync(path.dirname(path.join(source,url)),{recursive:true});writeFileSync(path.join(source,url),b);pins.push({url,bytes:b.length,sha256:sha(b)});return b;};
 const oldUrl=prefix+'assets/old.gltf',newUrl=prefix+'assets/new.gltf',mesh=put(oldUrl,{meshes:[]}),output=Buffer.from('{"saved":"current ground"}');writeFileSync(path.join(candidate,'mesh.gltf'),output);
 const approval=Buffer.from(JSON.stringify({savedCandidate:candidate,variantCount:36,replacements:[{sourceUrl:oldUrl,sourceSha256:sha(mesh),url:newUrl,kind:'mesh'}],outputs:[{file:'mesh.gltf',url:newUrl,bytes:output.length,sha256:sha(output)}]}));writeFileSync(path.join(candidate,'approval.json'),approval);
 const serviceUrl=prefix+'variants/kept/service.json',evidence=prefix+'variants/kept/GROUND.json';put(serviceUrl,{id:'kept',assets:{mesh:{url:oldUrl}}});put(evidence,{source:candidate,approvalSha256:sha(approval)});const manifest={variants:{kept:{id:'kept',serviceUrl,evidence:{'GROUND.json':evidence}}},files:pins};writeFileSync(path.join(source,prefix,'manifest.json'),JSON.stringify(manifest));cpSync(source,stage,{recursive:true});return{source,stage,candidate,manifest,serviceUrl};}
it('reapplies the current hash-bound saved ground from retained variant evidence without restoring the other 35 variants',()=>{
 const f=fixture(),result=retainSavedGround(f.stage,f.manifest,f.source,['kept']);expect(result?.variants).toBe(1);const m=JSON.parse(readFileSync(path.join(f.stage,prefix,'manifest.json'),'utf8'));expect(Object.keys(m.variants)).toEqual(['kept']);expect(JSON.parse(readFileSync(path.join(f.stage,f.serviceUrl),'utf8')).assets.mesh.url).toBe(prefix+'assets/new.gltf');
});
it('stops before changing the stage if the current saved candidate or pinned reference changed',()=>{
 const f=fixture(),before=readFileSync(path.join(f.stage,f.serviceUrl));writeFileSync(path.join(f.candidate,'approval.json'),'changed');expect(()=>retainSavedGround(f.stage,f.manifest,f.source,['kept'])).toThrow('Saved ground candidate missing or changed');expect(readFileSync(path.join(f.stage,f.serviceUrl))).toEqual(before);
 const g=fixture();writeFileSync(path.join(g.source,prefix,'variants/kept/GROUND.json'),'changed');expect(()=>retainSavedGround(g.stage,g.manifest,g.source,['kept'])).toThrow('Changed retained ground reference');
});
