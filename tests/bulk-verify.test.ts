import {it,expect} from 'vitest';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {snapshot,inventory} from '../tools/bulk/inventory';
import {verifyBulk} from '../tools/bulk/verify';
import {convertRoutes} from '../tools/bulk/routes';
it('independently rejects changed sources and corrupt generated files',()=>{
 const root=mkdtempSync(path.join(os.tmpdir(),'bulk-verify-'));const library=path.join(root,'source'),output=path.join(root,'out'),reportDirectory=path.join(root,'report');
 try{for(const dir of [library,output,reportDirectory])mkdirSync(dir);writeFileSync(path.join(library,'readme.txt'),'original');writeFileSync(path.join(output,'asset.bin'),'converted');
 const save=(name:string,data:unknown)=>writeFileSync(path.join(reportDirectory,name),JSON.stringify(data));save('inventory.json',inventory(library));save('source-before.json',snapshot(library));save('output-files.json',snapshot(output));save('report.json',{routes:[],trains:[]});
 expect(verifyBulk({library,output,reportDirectory}).passed).toBe(true);writeFileSync(path.join(library,'readme.txt'),'changed');writeFileSync(path.join(output,'asset.bin'),'corrupt');const result=verifyBulk({library,output,reportDirectory});expect(result.passed).toBe(false);expect(result.errors.some(e=>e.includes('Source library changed'))).toBe(true);expect(result.errors.some(e=>e.includes('hash mismatch'))).toBe(true);
 }finally{rmSync(root,{recursive:true,force:true});}
});
it('audits blocked syntax evidence without inventing a normalized extent, while checking valid extents',async()=>{
 const root=mkdtempSync(path.join(os.tmpdir(),'bulk-blocked-verify-')),library=path.join(root,'source'),output=path.join(root,'out'),reportDirectory=path.join(root,'report');
 try{
  for(const dir of [library,output,reportDirectory])mkdirSync(dir);
  const routeDirectory=path.join(library,'Routes','sample','Route');mkdirSync(routeDirectory,{recursive:true});
  writeFileSync(path.join(routeDirectory,'broken.csv'),'With Track\n0,.Sta (Origin) ()\n250');
  writeFileSync(path.join(routeDirectory,'valid.csv'),'With Track\n0,.Sta Origin;0.0000;0.0010;0;-1;;;;;,.Stop 0\n200,.Sta End;0.0100;0.0110;0;-1;;;;;,.Stop 0\n250');
  const discovered=inventory(library),routes=await convertRoutes({library,output,variants:discovered.routes});
  const save=(name:string,data:unknown)=>writeFileSync(path.join(reportDirectory,name),JSON.stringify(data));
  save('inventory.json',discovered);save('source-before.json',snapshot(library));save('output-files.json',snapshot(output));save('report.json',{routes,trains:[]});
  expect(routes.find(r=>r.sourceFile.endsWith('broken.csv'))).toMatchObject({status:'blocked',sourceIrPath:expect.any(String)});
  expect(routes.find(r=>r.sourceFile.endsWith('valid.csv'))?.extent?.endMeters).toBe(250);
  expect(verifyBulk({library,output,reportDirectory}).passed).toBe(true);
  routes.find(r=>r.sourceFile.endsWith('valid.csv'))!.extent!.endMeters=200;save('report.json',{routes,trains:[]});
  expect(verifyBulk({library,output,reportDirectory}).errors.some(e=>e.startsWith('Source IR range differs'))).toBe(true);
 }finally{rmSync(root,{recursive:true,force:true});}
});
