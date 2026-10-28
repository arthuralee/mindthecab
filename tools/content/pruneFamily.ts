/** Offline reachability pruning. Retained documents/assets are copied verbatim. */
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import type {ContentLibrary} from '../../src/content/library';

const sha=(bytes:Uint8Array)=>createHash('sha256').update(bytes).digest('hex');
const json=(value:unknown)=>Buffer.from(JSON.stringify(value,null,2)+'\n');
export function pruneFamilyOwner(root:string,kind:'routes'|'trains',family:string,ids:string[],catalog:ContentLibrary) {
 root=path.resolve(root);
 if(!/^[a-z0-9][a-z0-9-]*$/.test(family)||!ids.length||new Set(ids).size!==ids.length)throw Error('Invalid family pruning selection');
 const prefix=`/content/${kind}/${family}/`,folder=path.join(root,prefix),file=path.join(folder,'manifest.json');
 for(let directory=folder;directory!==path.dirname(path.resolve(root));directory=path.dirname(directory))if(lstatSync(directory).isSymbolicLink())throw Error('Prune a private copy, not a linked owner');
 const before=readFileSync(file),manifest=JSON.parse(before.toString());
 if(manifest.schemaVersion!==2||manifest.kind!==(kind==='routes'?'route':'train')||manifest.id!==family)throw Error('Invalid canonical family to prune');
 const pins=new Map<string,any>();
 for(const pin of manifest.files){if(pins.has(pin.url)||!pin.url.startsWith(prefix)||path.posix.normalize(pin.url)!==pin.url||/[?#\\]/.test(pin.url))throw Error('Unsafe/duplicate input pin '+pin.url);pins.set(pin.url,pin);}
 const diskFiles:string[]=[];
 const inventory=(directory:string)=>{for(const entry of readdirSync(directory,{withFileTypes:true})){const disk=path.join(directory,entry.name);if(entry.isSymbolicLink())throw Error('Linked family file '+disk);if(entry.isDirectory())inventory(disk);else if(entry.isFile())diskFiles.push(disk);else throw Error('Unsupported family file '+disk);}};inventory(folder);
 const variants=Object.fromEntries(ids.slice().sort().map(id=>{const variant=manifest.variants[id];if(!variant||variant.id!==id)throw Error('Missing retained variant '+id);return[id,variant];}));
 const removedVariants=Object.keys(manifest.variants).filter(id=>!variants[id]).sort();
 const changed=new Map<string,Buffer>();
 const summaries=ids.slice().sort().map(id=>({id,title:manifest.variants[id].title,evidence:manifest.variants[id].evidence}));
 changed.set(prefix+'IMPORT-REPORT.json',json({schemaVersion:1,familyId:family,baseFamilyId:manifest.baseFamilyId,edition:manifest.edition,variants:summaries,notes:'Only catalog-selected variants and their dependency closure are published. Retired variants and full authoring evidence remain in the private archive. Per-variant reports retain limitations and review status.'}));
 changed.set(prefix+'IMPORT-REPORT.md',Buffer.from(`# ${manifest.title} family\n\nOnly the ${ids.length} catalog-selected variants and their required files are published. Retired records and full authoring evidence are privately archived. Per-variant import reports retain source limitations.\n`));
 if(manifest.edition==='remastered')changed.set(prefix+'REMASTER.md',Buffer.from(`# ${manifest.title} remastered family\n\nThis package contains ${ids.length} selected variants and their required saved assets. Variant REMASTER.md files retain the original scope, provenance, limitations and review status. Pruning changes no retained scenery, sound, operations or approval. Full source-bound authoring evidence remains private.\n`));
 const kept=new Map<string,Buffer>();
 const read=(url:string)=>{const bytes=readFileSync(path.join(root,url)),pin=pins.get(url);if(!pin||bytes.length!==pin.bytes||sha(bytes)!==pin.sha256)throw Error('Changed/unpinned pruning input '+url);return bytes;};
 const visit=(url:string)=>{
  if(kept.has(url))return;if(!url.startsWith(prefix)||path.posix.normalize(url)!==url||/[?#\\]/.test(url))throw Error('Cross-owner/unsafe pruning dependency '+url);
  const bytes=changed.get(url)??read(url);kept.set(url,bytes);
  if(/\.(json|gltf)$/i.test(url)&&!url.endsWith('IMPORT-REPORT.json'))walk(JSON.parse(bytes.toString()),url);
 };
 const walk=(value:any,base:string,key?:string):void=>{
  if(typeof value==='string'){if(value.startsWith('/content/'))visit(value);else if(key==='uri'&&!value.startsWith('data:')){if(/^[a-z]+:/i.test(value))throw Error('External pruning URI '+value);visit(path.posix.resolve(path.posix.dirname(base),value));}}
  else if(Array.isArray(value))value.forEach(item=>walk(item,base));else if(value&&typeof value==='object')for(const[k,item]of Object.entries(value))if(!['sources','provenance'].includes(k))walk(item,base,k);
 };
 walk(manifest.audioDelivery,file);
 walk(manifest.geometryDelivery,file);
 for(const [id,variant]of Object.entries(variants)){walk(variant,file);for(const url of pins.keys())if(url.startsWith(prefix+`variants/${id}/`))visit(url);}
 for(const item of catalog[kind].filter(item=>item.familyId===family))if(item.presentation?.previewImage)visit(item.presentation.previewImage);
 for(const url of changed.keys())visit(url);
 const files=[...kept].sort(([a],[b])=>a.localeCompare(b)).map(([url,bytes])=>({url,bytes:bytes.length,sha256:sha(bytes)}));
 const next={...manifest,variants,files,buildId:sha(json({variants,files})).slice(0,24)};
 // All reads/closure checks complete before changing this staged owner.
 for(const[url,bytes]of changed)writeFileSync(path.join(root,url),bytes);
 writeFileSync(file,json(next));
 const keepDisk=new Set([...kept.keys(),prefix+'manifest.json']);
 for(const disk of diskFiles){const url='/'+path.relative(root,disk).split(path.sep).join('/');if(!keepDisk.has(url))rmSync(disk);}
 const removeEmpty=(directory:string)=>{for(const entry of readdirSync(directory,{withFileTypes:true}))if(entry.isDirectory())removeEmpty(path.join(directory,entry.name));if(directory!==folder&&!readdirSync(directory).length)rmSync(directory,{recursive:true});};removeEmpty(folder);
 return {family,buildId:next.buildId,variants:ids.slice().sort(),removedVariants,before:{files:manifest.files.length,bytes:manifest.files.reduce((n:number,f:any)=>n+f.bytes,0)},after:{files:files.length,bytes:files.reduce((n,f)=>n+f.bytes,0)},manifestSha256:sha(json(next))};
}
