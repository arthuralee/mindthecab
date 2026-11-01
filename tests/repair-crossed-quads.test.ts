import {it,expect} from 'vitest';
import {cpSync,existsSync,mkdtempSync,mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {parseB3d} from '../src/import/b3d';
import {toGltf} from '../src/import/gltf';
import {sha256} from '../tools/content/saved-inputs';
import {auditCrossedQuads,stageCrossedQuads,activateCrossedQuads} from '../tools/content/repair-crossed-quads';
import {aggregateFamilyContent} from '../tools/content/families';

it('repairs source-verified saved geometry without replacing artwork or operations, survives packaging and rejects concurrent drift',()=>{
 const work=mkdtempSync(path.join(tmpdir(),'quad-repair-')),root=path.join(work,'public'),library=path.join(work,'library');
 const encode=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
 try{
  cpSync('fixtures/development',root,{recursive:true});mkdirSync(path.join(library,'Object'),{recursive:true});
  const source=Buffer.from('[MeshBuilder]\nVertex 3,0,0\nVertex 4,0,0\nVertex 3,1,0\nVertex 0,0,0\nVertex 0,1,0\nVertex 1,0,0\nVertex 1,1,0\nFace2 0,1,2\nFace2 3,4,5,6\nCoordinates 4,0,1\nCoordinates 5,1,0\nCoordinates 6,1,1');
  const sourceFile=path.join(library,'Object/column.b3d');writeFileSync(sourceFile,source);
  // Emulate historical fan output, with an odd triangle before the crossed quad.
  const meshes=parseB3d(source.toString());for(const mesh of meshes)mesh.faces=mesh.faces.flatMap(face=>face.indices.length===4?[{...face,indices:[face.indices[0],face.indices[1],face.indices[2]]},{...face,indices:[face.indices[0],face.indices[2],face.indices[3]]}]:[face]);
  const exported=toGltf(meshes,()=>undefined),g=exported.json as any;
  const catalog=JSON.parse(readFileSync(path.join(root,'content/catalog.json'),'utf8')),launch=catalog.launches[0];
  const manifest=JSON.parse(readFileSync(path.join(root,launch.routeManifestUrl),'utf8')),prefix=path.posix.dirname(launch.routeManifestUrl)+'/';
  const pin=(url:string,bytes:Buffer)=>{mkdirSync(path.dirname(path.join(root,url)),{recursive:true});writeFileSync(path.join(root,url),bytes);manifest.files=manifest.files.filter((f:any)=>f.url!==url);manifest.files.push({url,sha256:sha256(bytes),bytes:bytes.length});};
  const bin=prefix+'assets/'+sha256(exported.binary)+'.bin';pin(bin,Buffer.from(exported.binary));g.buffers[0].uri=bin;
  const gltf=encode(g),url=prefix+'assets/'+sha256(gltf)+'.gltf';pin(url,gltf);
  const variant=manifest.variants[launch.routeId],service=JSON.parse(readFileSync(path.join(root,variant.serviceUrl),'utf8'));
  service.assets.column={id:'column',kind:'mesh',sourcePath:'Object/column.b3d',sourceSha256:sha256(source),url,bytes:gltf.length,dependencies:[]};
  pin(variant.serviceUrl,encode(service));writeFileSync(path.join(root,launch.routeManifestUrl),encode(manifest));
  const originalService=structuredClone(service),catalogBefore=readFileSync(path.join(root,'content/catalog.json'));
  const report=auditCrossedQuads(root,library);expect(report.owners).toHaveLength(1);expect(report.owners[0].changes[0].quads).toBe(1);
  rmSync(sourceFile);const scoped=auditCrossedQuads(root,library,['trains/test-emu']);expect(scoped.owners).toEqual([]);expect(scoped.skipped).toEqual([]);writeFileSync(sourceFile,source);
  expect(()=>auditCrossedQuads(root,library,['routes/missing'])).toThrow('Unrecognized selected owner');
  expect(()=>auditCrossedQuads(root,library,['routes/../escape'])).toThrow('Unsafe selected owner');
  expect(auditCrossedQuads(root,library,['routes/harbour-test']).owners).toHaveLength(1);
  const stage=path.join(work,'stage');stageCrossedQuads(root,library,stage);
  writeFileSync(sourceFile,Buffer.concat([source,Buffer.from('\n; edit')]));expect(()=>activateCrossedQuads(stage)).toThrow('Source changed');writeFileSync(sourceFile,source);
  writeFileSync(path.join(root,'content/catalog.json'),encode({...catalog,title:'concurrent edit'}));expect(()=>activateCrossedQuads(stage)).toThrow('Catalog changed');writeFileSync(path.join(root,'content/catalog.json'),catalogBefore);
  activateCrossedQuads(stage);
  const repaired=JSON.parse(readFileSync(path.join(root,variant.serviceUrl),'utf8'));
  expect({...repaired,assets:originalService.assets}).toEqual(originalService);
  expect(repaired.assets.column.url).not.toBe(url);expect(readFileSync(path.join(root,url))).toEqual(gltf);
  const next=JSON.parse(readFileSync(path.join(root,repaired.assets.column.url),'utf8'));expect(next.materials).toEqual(g.materials);
  expect(readFileSync(path.join(root,next.buffers[0].uri))).toEqual(Buffer.from(toGltf(parseB3d(source.toString()),()=>undefined).binary));
  expect(readFileSync(path.join(root,'content/catalog.json'))).toEqual(catalogBefore);
  expect(auditCrossedQuads(root,library).owners).toHaveLength(0);
  const reaggregated=path.join(work,'reaggregated');aggregateFamilyContent(root,reaggregated);
  const m=JSON.parse(readFileSync(path.join(reaggregated,launch.routeManifestUrl),'utf8'));
  expect(m.variants[launch.routeId].evidence['GEOMETRY-REPAIRS.json']).toBeTruthy();
  expect(auditCrossedQuads(reaggregated,library).owners).toHaveLength(0);
  expect(existsSync(path.join(stage,'original-public',launch.routeManifestUrl))).toBe(true);
 }finally{rmSync(work,{recursive:true,force:true});}
});
