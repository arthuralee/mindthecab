import {afterEach,expect,it} from 'vitest';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createSourceDependencyResolver,type SourcePathRecovery} from '../tools/bulk/dependencies';
import {convertRoutes} from '../tools/bulk/routes';
import {checkSavedDependencies} from '../tools/bulk/check-dependencies';
const roots:string[]=[];afterEach(()=>{for(const root of roots.splice(0))rmSync(root,{recursive:true,force:true});});
const hash=(value:string)=>createHash('sha256').update(value).digest('hex');
const mesh='[MeshBuilder]\nVertex 0,0,0\nVertex 1,0,0\nVertex 0,0,25\nFace 0,1,2';
function fixture(){const root=mkdtempSync(path.join(tmpdir(),'source-paths-'));roots.push(root);const library=path.join(root,'library'),output=path.join(root,'converted');mkdirSync(path.join(library,'Object'),{recursive:true});const save=(p:string,bytes:string)=>{const file=path.join(library,p);mkdirSync(path.dirname(file),{recursive:true});writeFileSync(file,bytes);return file;};return {root,library,output,save};}
const route='[Object]\nRail(0)=old/track.b3d\n[Railway]\n0 @station(A) @stop(0)\n100 @station(B) @stop(0)';
it('reports unique and ambiguous relocations without selecting a same-name file or searching other packages',()=>{
 const f=fixture();f.save('Object/new/track.b3d',mesh);f.save('../neighbor/absent.b3d',mesh);
 let resolve=createSourceDependencyResolver(f.library),r=resolve(path.join(f.library,'Object'),'old\\TRACK.b3d');expect(r.file).toBeUndefined();expect(r.finding).toMatchObject({status:'relocated',requestedPath:'Object/old/TRACK.b3d',candidates:[{path:'Object/new/track.b3d',sha256:hash(mesh)}]});
 expect(resolve(path.join(f.library,'Object'),'absent.b3d').finding?.status).toBe('missing');expect(()=>resolve(f.library,'../neighbor/absent.b3d')).toThrow('escapes');expect(()=>resolve(f.library,'C:\\track.b3d')).toThrow('Absolute');
 f.save('Object/another/track.b3d',mesh+'\n; different');resolve=createSourceDependencyResolver(f.library);r=resolve(path.join(f.library,'Object'),'old/track.b3d');expect(r.finding?.status).toBe('ambiguous');expect(r.finding?.candidates).toHaveLength(2);expect(r.file).toBeUndefined();
});
it('requires an exact reviewed target hash and prefers an existing exact path',()=>{
 const f=fixture(),target=f.save('Object/new/track.b3d',mesh),recovery:SourcePathRecovery={packageRoot:'',requestedPath:'Object/old/track.b3d',targetPath:'Object/new/track.b3d',targetSha256:hash(mesh),evidence:'fixture source review'};
 let resolve=createSourceDependencyResolver(f.library,[recovery]);expect(resolve(path.join(f.library,'Object'),'OLD/track.b3d')).toMatchObject({file:target,finding:{status:'recovered',recovery}});
 f.save('Object/new/track.b3d',mesh+'\n; changed');resolve=createSourceDependencyResolver(f.library,[recovery]);expect(resolve(path.join(f.library,'Object'),'old/track.b3d')).toMatchObject({file:undefined,finding:{status:'recovery-conflict'}});
 const exact=f.save('Object/old/track.b3d',mesh);resolve=createSourceDependencyResolver(f.library,[recovery]);expect(resolve(path.join(f.library,'Object'),'OLD/TRACK.B3D')).toEqual({file:exact});
});
it('records stale-folder evidence and placement loss instead of silently binding a unique candidate',async()=>{
 const f=fixture();f.save('Object/new/track.b3d',mesh);f.save('route.rw',route);
 const [r]=await convertRoutes({library:f.library,output:f.output,variants:[{id:'route',sourceFile:'route.rw'}]});expect(r.diagnostics.some(d=>d.code==='SOURCE_DEPENDENCY_RELOCATED'&&d.severity==='error')).toBe(true);
 const saved=JSON.parse(readFileSync(path.join(f.output,r.normalizedPath!),'utf8'));expect(saved.normalized.placements.length).toBeGreaterThan(0);expect(saved.assetBindings['rail:0']).toBeUndefined();
 const audit=checkSavedDependencies({library:f.library,converted:f.output});expect(audit.reconversionRequired).toBe(1);expect(audit.findings[0].finding.candidates[0].path).toBe('Object/new/track.b3d');
});
it('reuses reviewed source mappings during conversion and retains all rail placements and provenance',async()=>{
 const f=fixture();f.save('Object/new/track.b3d',mesh);f.save('route.rw',route);const pathRecoveries=[{packageRoot:'',requestedPath:'Object/old/track.b3d',targetPath:'Object/new/track.b3d',targetSha256:hash(mesh),evidence:'fixture source review'}];
 const [r]=await convertRoutes({library:f.library,output:f.output,pathRecoveries,variants:[{id:'route',sourceFile:'route.rw'}]});expect(r.dependencyAudit?.findings[0].status).toBe('recovered');expect(r.diagnostics.some(d=>d.code==='OBJECT_CONVERSION_FAILED')).toBe(false);
 const saved=JSON.parse(readFileSync(path.join(f.output,r.normalizedPath!),'utf8'));expect(saved.assetBindings['rail:0']).toBeTruthy();expect(r.assets.some(a=>a.sourceFile==='Object/new/track.b3d'&&a.sourceSha256===hash(mesh))).toBe(true);expect(saved.normalized.placements.length).toBeGreaterThan(0);
});
it('keeps nested texture relocation blockers across cached meshes in later variants',async()=>{
 const f=fixture();f.save('Object/track.b3d',mesh+'\n[Texture]\nLoad old/stone.bmp');f.save('Object/new/stone.bmp','candidate artwork');f.save('a.rw',route.replace('old/track','track'));f.save('b.rw',route.replace('old/track','track'));
 const results=await convertRoutes({library:f.library,output:f.output,variants:['a','b'].map(id=>({id,sourceFile:id+'.rw'}))});
 for(const r of results){expect(r.assets.some(a=>a.kind==='mesh')).toBe(true);expect(r.dependencyAudit?.findings.some(f=>f.status==='relocated'&&f.requestedPath==='Object/old/stone.bmp')).toBe(true);expect(r.diagnostics.some(d=>d.code==='SOURCE_DEPENDENCY_RELOCATED')).toBe(true);}
});
it('upgrades an unused declaration finding when a later variant actually places its cached mesh',async()=>{
 const f=fixture();f.save('Object/track.b3d',mesh+'\n[Texture]\nLoad old/stone.bmp');f.save('Object/new/stone.bmp','candidate artwork');f.save('a.rw',route.replace('Rail(0)=old/track','FreeObj(9)=track'));f.save('b.rw',route.replace('old/track','track'));
 const [unused,used]=await convertRoutes({library:f.library,output:f.output,variants:['a','b'].map(id=>({id,sourceFile:id+'.rw'}))});
 expect(unused.dependencyAudit?.findings[0]).toMatchObject({status:'relocated',required:false});expect(unused.diagnostics.filter(d=>d.code==='SOURCE_DEPENDENCY_RELOCATED').every(d=>d.severity==='info')).toBe(true);
 expect(used.dependencyAudit?.findings[0]).toMatchObject({status:'relocated',required:true});expect(used.diagnostics.some(d=>d.code==='SOURCE_DEPENDENCY_RELOCATED'&&d.severity==='error')).toBe(true);
 const audit=checkSavedDependencies({library:f.library,converted:f.output,routeIds:['a']});expect(audit.reconversionRequired).toBe(0);
});
