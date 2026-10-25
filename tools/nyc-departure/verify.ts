/** Read-only integrity checks for the saved candidate; never exports or publishes. */
import {readFileSync,realpathSync} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
const root=realpathSync(path.resolve('reference-content/remaster/candidates/nyc-departure-v1'));
const safe=(name:string)=>{
 if(!name||path.isAbsolute(name)||/[%?#\\\x00-\x1f]/.test(name)||name.split('/').some(p=>!p||p==='.'||p==='..')||/^[a-z]+:/i.test(name))throw Error('Unsafe saved resource '+name);
 const file=realpathSync(path.join(root,name));
 if(!file.startsWith(root+path.sep))throw Error('Escaping saved resource '+name);
 return file;
};
const read=(name:string)=>readFileSync(safe(name));
const manifest=JSON.parse(read('manifest.json').toString());
const sha=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex');
const listed=new Set<string>();
for(const f of manifest.files){
 if(listed.has(f.file))throw Error('Duplicate resource '+f.file);
 listed.add(f.file);const bytes=read(f.file);
 if(bytes.length!==f.bytes||sha(bytes)!==f.sha256)throw Error('File lock '+f.file);
}
const entryIds=new Set<string>();
let triangles=0,degenerate=0;
const windingCounts:Record<string,number>={},degenerateCounts:Record<string,number>={};
for(const e of manifest.entries){
 if(entryIds.has(e.id))throw Error('Duplicate entry '+e.id);
 entryIds.add(e.id);
 for(const variant of ['original','remastered']){
  const key=e.id+'-'+variant;
  if(!listed.has(e[variant].url))throw Error('Unlisted model '+key);
  const g=JSON.parse(read(e[variant].url).toString());
  for(const r of [...g.buffers,...g.images??[]])if(!r.uri||!listed.has(r.uri))throw Error('Unlisted dependency '+r.uri);
  const buffers=g.buffers.map((b:any)=>read(b.uri));
  const array=(ai:number)=>{
   const a=g.accessors[ai],v=g.bufferViews[a.bufferView],bytes:Buffer=buffers[v.buffer];
   const size=({5121:1,5123:2,5125:4,5126:4} as Record<number,number>)[a.componentType];
   const n=({SCALAR:1,VEC2:2,VEC3:3,VEC4:4} as Record<string,number>)[a.type];
   const off=(v.byteOffset??0)+(a.byteOffset??0),stride=v.byteStride??n*size;
   if(!size||!n||!Number.isInteger(a.count)||a.count<0||!Number.isInteger(off)||off<0||stride<n*size||off+(a.count?((a.count-1)*stride+n*size):0)>bytes.length)throw Error('Invalid accessor '+key);
   return Array.from({length:a.count},(_,i)=>Array.from({length:n},(_,j)=>{
    const o=off+i*stride+j*size;
    return a.componentType===5126?bytes.readFloatLE(o):a.componentType===5125?bytes.readUInt32LE(o):a.componentType===5123?bytes.readUInt16LE(o):bytes.readUInt8(o);
   }));
  };
  for(const m of g.meshes)for(const p of m.primitives){
   if(p.mode!==undefined&&p.mode!==4)throw Error('Unsupported primitive '+key);
   const attributes=Object.fromEntries(Object.entries(p.attributes).map(([name,index])=>[name,array(Number(index))]));
   if(!Object.values(attributes).every(values=>values.flat().every(Number.isFinite)))throw Error('Nonfinite '+key);
   const ps=attributes.POSITION,ns=attributes.NORMAL,ix=array(p.indices).flat();
   if(!ps||!ns||ps.length!==ns.length||ix.length%3||ix.some(i=>!Number.isInteger(i)||i<0||i>=ps.length))throw Error('Invalid triangle attributes '+key);
   for(let i=0;i<ix.length;i+=3){
    triangles++;const [a,b,c]=ix.slice(i,i+3).map(j=>ps[j]);
    const u=b.map((v,j)=>v-a[j]),v=c.map((v,j)=>v-a[j]);
    const cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    if(Math.hypot(...cross)<1e-9){degenerate++;degenerateCounts[key]=(degenerateCounts[key]??0)+1;continue;}
    if(cross.reduce((n,x,j)=>n+x*ns[ix[i]][j],0)<-1e-6)windingCounts[key]=(windingCounts[key]??0)+1;
   }
  }
 }
}
for(const e of manifest.entries){
 if((windingCounts[e.id+'-remastered']??0)>(windingCounts[e.id+'-original']??0))throw Error('New normal winding mismatch '+e.id);
 if((degenerateCounts[e.id+'-remastered']??0)>(degenerateCounts[e.id+'-original']??0))throw Error('New degenerate triangle '+e.id);
}
console.log(JSON.stringify({entries:manifest.entries.length,files:manifest.files.length,triangles,degenerateSourceTriangles:degenerate,retainedSourceWindingMismatches:windingCounts,status:'passed'}));
