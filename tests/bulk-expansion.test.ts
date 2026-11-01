import {describe,it,expect} from 'vitest';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';import path from 'node:path';
import {expandRouteSource} from '../tools/bulk/expand-source';
const setup=()=>{
 const library=mkdtempSync(path.join(tmpdir(),'bve-expansion-')),root=path.join(library,'Routes/package');mkdirSync(path.join(root,'Route'),{recursive:true});
 const put=(name:string,text:string|Buffer)=>{const file=path.join(root,name);mkdirSync(path.dirname(file),{recursive:true});writeFileSync(file,text);return file;};
 return{library,root,put,close:()=>rmSync(library,{recursive:true,force:true})};
};
describe('confined deterministic offline CSV expansion',()=>{
 it('retains unexpanded inputs exactly, including CRLF',()=>{
  const f=setup();try{const file=f.put('Route/main.csv','With Track\r\n25,.Stop 0\r\n');expect(expandRouteSource(f.library,f.root,file,'seed')).toEqual({text:readFileSync(file,'utf8')});}finally{f.close();}
 });
 it('saves repeatable weighted choices, validates all alternatives and resolves nested files from their own directory',()=>{
  const f=setup();try{
   const file=f.put('Route/main.csv','$Include(parts/a.csv;2;parts/b.csv;3)\nWith Track\n100,.FreeObj 0;$Rnd(10;13)');
   f.put('Route/parts/a.csv','$Include(inner.csv)');f.put('Route/parts/b.csv','$Include(inner.csv)');f.put('Route/parts/inner.csv','Route.Comment selected');
   const result=expandRouteSource(f.library,f.root,file,'source-pin');expect(result).toEqual(expandRouteSource(f.library,f.root,file,'source-pin'));
   expect(result.expansion!.sources).toHaveLength(4);expect(result.expansion!.choices[0].alternatives!.map(a=>a.weight)).toEqual([2,3]);
   expect(result.text).toContain('Route.Comment selected');expect(result.text).not.toContain('$Include');expect(result.text).not.toContain('$Rnd');
   expect(Number(result.expansion!.choices.at(-1)!.selected)).toBeGreaterThanOrEqual(10);expect(Number(result.expansion!.choices.at(-1)!.selected)).toBeLessThanOrEqual(13);
   expect(result.expansion!.lines[0]).toMatchObject({file:'Routes/package/Route/parts/inner.csv',line:1});
   rmSync(path.join(f.root,'Route/parts/b.csv'));expect(()=>expandRouteSource(f.library,f.root,file,'source-pin')).toThrow('Missing source include');
  }finally{f.close();}
 });
 it('applies nested include offsets only to chainage expressions and retains Unicode include source pins',()=>{
  const f=setup();try{
   const file=f.put('Route/main.csv','With Track\n$Include(part.csv:25)\n200,.Stop 0');
   const text='0,.Sta 香港;12.00;12.01\n25,.Stop 0';f.put('Route/part.csv',Buffer.concat([Buffer.from([255,254]),Buffer.from(text,'utf16le')]));
   const result=expandRouteSource(f.library,f.root,file,'seed');expect(result.text).toContain('25,.Sta 香港;12.00;12.01\n50,.Stop 0\n200,.Stop 0');
   expect(result.expansion!.lines[1]).toMatchObject({file:'Routes/package/Route/part.csv',line:1,offsetMeters:25});
  }finally{f.close();}
 });
 it('rejects escapes, symlinks, recursion, invalid weights and invalid random bounds',()=>{
  const f=setup();try{
   const file=f.put('Route/main.csv','$Include(../../other.csv)');expect(()=>expandRouteSource(f.library,f.root,file,'seed')).toThrow();
   f.put('Route/main.csv','$Include(main.csv)');expect(()=>expandRouteSource(f.library,f.root,file,'seed')).toThrow('cycle');
   f.put('Route/part.csv','Route.Comment ok');symlinkSync(path.join(f.root,'Route/part.csv'),path.join(f.root,'Route/link.csv'));
   f.put('Route/main.csv','$Include(link.csv)');expect(()=>expandRouteSource(f.library,f.root,file,'seed')).toThrow('Symlink');
   rmSync(path.join(f.root,'Route/link.csv'));
   f.put('Route/main.csv','$Include(part.csv;0)');expect(()=>expandRouteSource(f.library,f.root,file,'seed')).toThrow('Invalid include');
   f.put('Route/main.csv','With Track\n25,.FreeObj 0;$Rnd(5;1)');expect(()=>expandRouteSource(f.library,f.root,file,'seed')).toThrow('Invalid random');
   expect(()=>expandRouteSource(f.library,f.root,path.join(f.library,'other.csv'),'seed')).toThrow();
  }finally{f.close();}
 });
});
