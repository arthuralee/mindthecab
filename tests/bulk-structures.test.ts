import {expect,it} from 'vitest';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {convertRoutes} from '../tools/bulk/routes';
it('converts distinct stretched platform meshes and binds every derived definition',async()=>{
 const temp=mkdtempSync(path.join(os.tmpdir(),'bulk-form-'));
 try{
 const library=path.join(temp,'library'),output=path.join(temp,'output');mkdirSync(path.join(library,'Object'),{recursive:true});
 const mesh='[MeshBuilder]\nVertex 1,0,0\nVertex 2,0,0\nVertex 1,0,25\nVertex 2,0,25\nFace 0,1,3,2';
 writeFileSync(path.join(library,'Object','form.b3d'),mesh);
 const kinds=['FormL','FormR','FormCL','FormCR','CrackL','CrackR'];
 writeFileSync(path.join(library,'route.rw'),'[Object]\n'+kinds.map(kind=>`${kind}(1)=form.b3d`).join('\n')+'\n[Railway]\n0 @rail(1,4,0) @form(0,1,0,1) @crack(0,1,1) @station(A) @stop(0)\n25 @rail(1,6,0)\n50 @station(B) @stop(0)\n75');
 const [result]=await convertRoutes({library,output,variants:[{id:'forms',sourceFile:'route.rw',railwayRoot:'.'}]});
 expect(result.normalizedPath).toBeTruthy();
 const saved=JSON.parse(readFileSync(path.join(output,result.normalizedPath!),'utf8'));
 const derived=Object.entries(saved.normalized.objectDefinitions).filter(([,d]:any)=>d.lateralTransform);
 expect(derived).toHaveLength(2);
 for(const [key]of derived)expect(saved.assetBindings[key]).toBeTruthy();
 expect(new Set(derived.map(([key])=>saved.assetBindings[key])).size).toBe(1);
 expect(result.assets.filter(asset=>asset.kind==='mesh')).toHaveLength(2);
 }finally{rmSync(temp,{recursive:true,force:true});}
});
