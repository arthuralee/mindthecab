/** Confined offline CSV $Include/$Rnd expansion. Saved choices are authoritative, never rerolled by packaging. */
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createPathResolver} from '../../src/import/files';
import {decodeLegacy} from '../../src/import/text';
import {csvExpressions} from '../../src/import/csvSyntax';
const hash=(b:Uint8Array|string)=>createHash('sha256').update(b).digest('hex');
export interface SourceExpansion {
 version:'csv-expansion-v1';seed:string;expandedSha256:string;
 sources:{path:string;sha256:string}[];
 lines:{file:string;line:number;offsetMeters:number}[];
 choices:{file:string;line:number;kind:'include'|'random';expression:string;selected:string;alternatives?:{path:string;weight:number;offsetMeters:number}[]}[];
}
export function expandRouteSource(library:string,packageRoot:string,sourceFile:string,seed:string,preparedRoot?:{text:string;sourceSha256:string}){
 library=path.resolve(library);packageRoot=path.resolve(packageRoot);sourceFile=path.resolve(sourceFile);
 if(packageRoot!==library&&!packageRoot.startsWith(library+path.sep))throw Error('Source expansion package escapes library');
 const resolve=createPathResolver(packageRoot),sources=new Map<string,string>(),lines:SourceExpansion['lines']=[],choices:SourceExpansion['choices']=[];
 const checkedSource=resolve(packageRoot,path.relative(packageRoot,sourceFile));if(!checkedSource)throw Error('Missing source entrypoint');sourceFile=checkedSource;
 const relative=(file:string)=>path.relative(library,file).split(path.sep).join('/');
 const active=new Set<string>();let bytes=0;
 const read=(file:string)=>{const b=readFileSync(file);if(b.length>32*1024*1024||sources.size>2048)throw Error('Source expansion input limit');if(file===sourceFile&&preparedRoot&&hash(b)!==preparedRoot.sourceSha256)throw Error('Changed prepared source entrypoint');sources.set(relative(file),hash(b));return b;};
 const random=(file:string,line:number,expression:string,ordinal:number)=>parseInt(hash(`${seed}\n${relative(file)}\n${line}\n${ordinal}\n${expression}`).slice(0,13),16)/0x10000000000000;
 const visit=(file:string,offset:number,depth:number):string[]=>{
  if(depth>16||active.has(file))throw Error('Source include cycle/depth limit: '+relative(file));active.add(file);
  try{
   const original=decodeLegacy(read(file)).text,text=file===sourceFile&&preparedRoot?preparedRoot.text:original,result:string[]=[];
   for(const [index,raw]of text.split(/\r?\n/).entries()){
    const line=index+1;
    if(raw.trim().startsWith(';')){result.push(raw);lines.push({file:relative(file),line,offsetMeters:offset});continue;}
    const include=/^\s*\$include\((.*)\)\s*,*\s*$/i.exec(raw);
    if(include){
     const args=include[1].split(';').map(x=>x.trim());
     const alternatives:{path:string;weight:number;offsetMeters:number;file:string}[]=[];
     for(let i=0;i<args.length;i+=2){
      const withOffset=/^(.*):([+-]?(?:\d+\.?\d*|\.\d+))$/.exec(args[i]);
      const name=withOffset?withOffset[1]:args[i],delta=withOffset?Number(withOffset[2]):0,weight=i+1<args.length?Number(args[i+1]):1;
      if(!name||!Number.isFinite(delta)||!Number.isFinite(weight)||weight<=0)throw Error(`Invalid include arguments ${relative(file)}:${line}`);
      const target=resolve(path.dirname(file),name);if(!target)throw Error(`Missing source include ${name} at ${relative(file)}:${line}`);
      read(target); // Native checks every declared alternative, including unselected files.
      alternatives.push({path:relative(target),file:target,weight,offsetMeters:delta});
     }
     const total=alternatives.reduce((n,a)=>n+a.weight,0);if(!Number.isFinite(total))throw Error('Include weight overflow');
     let draw=random(file,line,raw,0)*total,selected=alternatives.at(-1)!;
     for(const a of alternatives){draw-=a.weight;if(draw<0){selected=a;break;}}
     choices.push({file:relative(file),line,kind:'include',expression:raw,selected:selected.path,alternatives:alternatives.map(({file,...a})=>a)});
     for(const included of visit(selected.file,offset+selected.offsetMeters,depth+1))result.push(included);continue;
    }
    let ordinal=0;
    let expanded=raw.replace(/\$rnd\(\s*([+-]?\d+)\s*;\s*([+-]?\d+)\s*\)/gi,(expression,a,b)=>{
     const min=Number(a),max=Number(b);if(![min,max,max-min+1].every(Number.isSafeInteger)||max<min)throw Error(`Invalid random bounds ${relative(file)}:${line}`);
     const selected=String(min+Math.floor(random(file,line,expression,ordinal++)*(max-min+1)));
     choices.push({file:relative(file),line,kind:'random',expression,selected});return selected;
    });
    if(offset){expanded=csvExpressions(expanded,line).map(expression=>{
     const token=expression.trim();return /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(token)?String(Number(token)+offset):expression;
    }).join(',');}
    bytes+=Buffer.byteLength(expanded);if(bytes>32*1024*1024||lines.length>=500000)throw Error('Expanded source size limit');
    result.push(expanded);lines.push({file:relative(file),line,offsetMeters:offset});
   }
   return result;
  }finally{active.delete(file);}
 };
 const original=decodeLegacy(read(sourceFile)).text,rootText=preparedRoot?.text??original;
 // Keep old no-macro input text byte-for-byte after decoding, including newline choices.
 if(!/^\s*\$include\(/im.test(rootText)&&!/[\$]rnd\(/i.test(rootText))return {text:rootText};
 const text=visit(sourceFile,0,0).join('\n');
 const expansion:SourceExpansion={version:'csv-expansion-v1',seed,expandedSha256:hash(text),sources:[...sources].map(([path,sha256])=>({path,sha256})).sort((a,b)=>a.path.localeCompare(b.path)),lines,choices};
 return {text,expansion};
}
