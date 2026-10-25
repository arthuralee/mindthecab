// Packages saved candidate bytes only. Never invokes authoring or generation.
import { readFile, writeFile, mkdir, copyFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { build } from 'esbuild';
const root=path.resolve(import.meta.dirname,'../..');
const saved=path.join(root,'reference-content/remaster/candidates/nyc-source-v1');
const target=path.join(root,'public/content/nyc-source-preview');
const manifest=JSON.parse(await readFile(path.join(saved,'manifest.json'),'utf8'));
for(const resource of manifest.files){
 const relative=resource.file;
 if(path.isAbsolute(relative)||relative.split('/').includes('..'))throw Error(`Unsafe saved resource ${relative}`);
 const bytes=await readFile(path.join(saved,relative));
 if(bytes.length!==resource.bytes||createHash('sha256').update(bytes).digest('hex')!==resource.sha256)throw Error(`Saved asset changed: ${relative}; re-author/review intentionally.`);
}
for(const relative of [...manifest.files.map(f=>f.file),'manifest.json']){const out=path.join(target,relative);await mkdir(path.dirname(out),{recursive:true});await copyFile(path.join(saved,relative),out);}
await copyFile(path.join(import.meta.dirname,'index.html'),path.join(target,'index.html'));
await build({entryPoints:[path.join(import.meta.dirname,'viewer.ts')],outfile:path.join(target,'viewer.js'),bundle:true,format:'esm',target:'es2022',minify:true,logLevel:'warning'});
const delivery=[...manifest.files.map(f=>f.file),'manifest.json','index.html','viewer.js'];
const hashes=[];
for(const file of delivery){const bytes=await readFile(path.join(target,file));hashes.push({file,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});}
await writeFile(path.join(target,'delivery.json'),JSON.stringify(hashes,null,2));
const dist=path.join(root,'dist');
if(await stat(dist).then(s=>s.isDirectory(),()=>false))for(const file of [...delivery,'delivery.json']){const dest=path.join(dist,'content/nyc-source-preview',file);await mkdir(path.dirname(dest),{recursive:true});await copyFile(path.join(target,file),dest);}
console.log(`Packaged ${delivery.length} files (${hashes.reduce((n,f)=>n+f.bytes,0)} bytes). http://127.0.0.1:4173/content/nyc-source-preview/index.html`);
