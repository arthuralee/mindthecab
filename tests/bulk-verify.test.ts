import {it,expect} from 'vitest';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {snapshot,inventory} from '../tools/bulk/inventory';
import {verifyBulk} from '../tools/bulk/verify';
it('independently rejects changed sources and corrupt generated files',()=>{
 const root=mkdtempSync(path.join(os.tmpdir(),'bulk-verify-'));const library=path.join(root,'source'),output=path.join(root,'out'),reportDirectory=path.join(root,'report');
 try{for(const dir of [library,output,reportDirectory])mkdirSync(dir);writeFileSync(path.join(library,'readme.txt'),'original');writeFileSync(path.join(output,'asset.bin'),'converted');
 const save=(name:string,data:unknown)=>writeFileSync(path.join(reportDirectory,name),JSON.stringify(data));save('inventory.json',inventory(library));save('source-before.json',snapshot(library));save('output-files.json',snapshot(output));save('report.json',{routes:[],trains:[]});
 expect(verifyBulk({library,output,reportDirectory}).passed).toBe(true);writeFileSync(path.join(library,'readme.txt'),'changed');writeFileSync(path.join(output,'asset.bin'),'corrupt');const result=verifyBulk({library,output,reportDirectory});expect(result.passed).toBe(false);expect(result.errors.some(e=>e.includes('Source library changed'))).toBe(true);expect(result.errors.some(e=>e.includes('hash mismatch'))).toBe(true);
 }finally{rmSync(root,{recursive:true,force:true});}
});
