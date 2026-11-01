import {describe,it,expect} from 'vitest';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';import path from 'node:path';
import {correctSourceText,type SourceCorrectionPlan} from '../tools/bulk/source-corrections';
import {convertRoutes} from '../tools/bulk/routes';
import {expandRouteSource} from '../tools/bulk/expand-source';
import {inventory,snapshot,sha256} from '../tools/bulk/inventory';
import {verifyBulk} from '../tools/bulk/verify';
const sourceFile='Routes/sample/Route/main.csv';
function plan(bytes:Buffer,line:number,original:string,replacement:string):SourceCorrectionPlan{return{schemaVersion:1,status:'accepted',scope:'personal-use-local-only',userEvidence:'User approved this exact missing-file limitation.',edits:[{sourceFile,sourceSha256:sha256(bytes),line,original,replacement,totalLines:bytes.toString().split('\n').length-(bytes.toString().endsWith('\n')?1:0),reason:'Explicit source correction'}],limitations:['Absent include behavior is unavailable.']};}
describe('explicit source correction preparation',()=>{
 it('retains original CRLF bytes and source pins while saving the exact prepared text',()=>{
  const bytes=Buffer.from('With Track\r\n$Include(absent.csv)\r\n250\r\n'),p=plan(bytes,2,'$Include(absent.csv)',''),old=Buffer.from(bytes);
  const result=correctSourceText(bytes,sourceFile,p);
  expect(bytes).toEqual(old);expect(result.text).toBe('With Track\r\n\r\n250\r\n');expect(result.correction).toMatchObject({sourceSha256:sha256(bytes),preparedTextSha256:sha256(result.text),userEvidence:p.userEvidence,planSha256:sha256(JSON.stringify(p)),plan:p});
  expect(correctSourceText(bytes,sourceFile,p)).toEqual(result);expect(correctSourceText(bytes,'Routes/other.csv',p)).toEqual({text:bytes.toString()});
 });
 it('refuses pending, missing authorization, changed inputs, shifted lines and duplicate or multiline edits',()=>{
  const bytes=Buffer.from('With Track\n$Include(absent.csv)'),p=plan(bytes,2,'$Include(absent.csv)','');
  expect(()=>correctSourceText(bytes,sourceFile,{...p,status:'pending-user-decision'})).toThrow('authorization');
  expect(()=>correctSourceText(bytes,sourceFile,{...p,userEvidence:''})).toThrow('authorization');
  expect(()=>correctSourceText(Buffer.concat([bytes,Buffer.from('\n')]),sourceFile,p)).toThrow('Changed source correction input');
  for(const edit of [{...p.edits[0],line:1},{...p.edits[0],totalLines:3},{...p.edits[0],replacement:'\n.With Track'},{...p.edits[0],reason:''}])expect(()=>correctSourceText(bytes,sourceFile,{...p,edits:[edit]})).toThrow();
  expect(()=>correctSourceText(bytes,sourceFile,{...p,edits:[p.edits[0],p.edits[0]]})).toThrow('anchor');
 });
 it('converts only an explicitly corrected root, retains other includes and independently detects changed evidence',async()=>{
  const root=mkdtempSync(path.join(tmpdir(),'source-correction-')),library=path.join(root,'library'),output=path.join(root,'output'),reports=path.join(root,'reports');
  try{
   const routeDirectory=path.join(library,'Routes/sample/Route');mkdirSync(routeDirectory,{recursive:true});mkdirSync(reports);
   const original='With Track\n$Include(stops.csv)\n$Include(absent.csv)\n250',bytes=Buffer.from(original),p=plan(bytes,3,'$Include(absent.csv)','');
   const file=path.join(library,sourceFile);writeFileSync(file,bytes);
   writeFileSync(path.join(routeDirectory,'stops.csv'),'0,.Sta Origin;0.0000;0.0010;0;-1;;;;;,.Stop 0\n200,.Sta End;0.0100;0.0110;0;-1;;;;;,.Stop 0');
   const inv=inventory(library),variants=inv.routes.filter(r=>r.sourceFile===sourceFile);
   const blocked=await convertRoutes({library,output,variants});expect(blocked[0].normalizedPath).toBeUndefined();expect(blocked[0].diagnostics[0].message).toContain('Missing source include');
   const corrected=await convertRoutes({library,output,variants,sourceCorrections:p});expect(corrected[0].normalizedPath).toBeTruthy();expect(readFileSync(file)).toEqual(bytes);
   expect(corrected[0].sourceExpansion!.sources.find(s=>s.path===sourceFile)!.sha256).toBe(sha256(bytes));
   const ir=JSON.parse(readFileSync(path.join(output,corrected[0].sourceIrPath!),'utf8'));expect(ir.originalSourceText).toBe(original);expect(ir.operations.filter((c:any)=>c.name==='sta')).toHaveLength(2);
   expect(()=>expandRouteSource(library,path.join(library,'Routes/sample'),file,'seed',{text:'250',sourceSha256:'0'.repeat(64)})).toThrow('Changed prepared source');
   // Inventory includes the included fragment, which also gets its own honest conversion result.
   const fragments=await convertRoutes({library,output,variants:inv.routes.filter(r=>r.sourceFile!==sourceFile)}),routes=[...corrected,...fragments];
   const save=(name:string,value:unknown)=>writeFileSync(path.join(reports,name),JSON.stringify(value));
   save('inventory.json',inv);save('source-before.json',snapshot(library));save('report.json',{routes,trains:[]});save('output-files.json',snapshot(output));
   expect(verifyBulk({library,output,reportDirectory:reports}).passed).toBe(true);
   ir.preparedSourceText+='\n999';writeFileSync(path.join(output,corrected[0].sourceIrPath!),JSON.stringify(ir));save('output-files.json',snapshot(output));
   expect(verifyBulk({library,output,reportDirectory:reports}).errors.some(e=>e.startsWith('Source correction verification failed'))).toBe(true);
  }finally{rmSync(root,{recursive:true,force:true});}
 });
});
