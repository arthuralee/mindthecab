import {it,expect} from 'vitest';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {atlasUv,cardAnchors,appendStaticFigures,figureAtlas,type StaticFigure} from '../tools/remaster/staticFigures';
import {SceneDetail} from '../tools/remaster/sceneDetail';
import {accessor} from '../tools/remaster/railProfiles';
import {sharp} from '../tools/f-remaster/surfaces';
import {sha256} from '../tools/content/saved-inputs';
import {resampleSavedLightmaps} from '../tools/remaster/savedLightmaps';
const quad=[[3,1,1],[4,2.75,0],[3,2.75,1],[3,1,1],[4,1,0],[4,2.75,0]];
const figure:StaticFigure={id:'example',sourceId:'example',triangles:1,textures:{},primitives:[{region:'body',position:[[-.1,0,0],[.1,0,0],[0,1,.1]],normal:[[0,0,1],[0,0,1],[0,0,1]],uv:[[0,0],[1,0],[.5,1]],indices:[0,1,2]}]};
it('retains card foot anchors and facing while rejecting unexpected source geometry',()=>{
 const a=cardAnchors([...quad,...quad]);expect(a).toHaveLength(1);expect(a[0].foot).toEqual([3.5,1,.5]);expect(a[0].height).toBe(1.75);expect(a[0].yaw).toBeCloseTo(-3*Math.PI/4);
 expect(()=>cardAnchors(quad.slice(0,5))).toThrow('Expected saved passenger quads');expect(()=>cardAnchors(quad.map(v=>[v[0]+v[1]*.2,v[1],v[2]]))).toThrow('nonvertical');
});
it('faces mirrored platform figures toward the track while retaining the approach direction',()=>{
 const left=cardAnchors(quad)[0],right=cardAnchors(quad.map(v=>[-v[0],v[1],v[2]]),1)[0];
 expect(right.foot).toEqual([-left.foot[0],left.foot[1],left.foot[2]]);expect(right.height).toBe(left.height);expect(Math.sin(left.yaw)).toBeLessThan(0);expect(Math.sin(right.yaw)).toBeGreaterThan(0);expect(Math.cos(left.yaw)).toBeLessThan(0);expect(Math.cos(right.yaw)).toBeLessThan(0);
});
it('keeps hair overscan inside a padded atlas tile instead of clamping source repeat UVs',()=>{
 const tile={x:512,y:1024,size:512,overscan:.0254};const left=atlasUv([-.015,.5],tile),edge=atlasUv([0,.5],tile);
 expect(left[0]).toBeLessThan(edge[0]);expect(left[0]).toBeGreaterThan(512/2048);expect(()=>atlasUv([1.03,0],tile)).toThrow('leaves its pinned tile');
});
it('freezes a finite indexed crowd at source feet with upward contact shade and bounded indices',()=>{
 const g:any={buffers:[],bufferViews:[],accessors:[],meshes:[],nodes:[],scenes:[{nodes:[]}]},d=new SceneDetail(g),a=cardAnchors(quad),built=appendStaticFigures(d,a,[figure],new Map([['example/body',{x:0,y:0,size:512}]]),{x:0,y:1536,size:512},0,1,5);let bytes:Buffer=Buffer.alloc(0);d.finish(b=>{bytes=b;return'geometry.bin';});
 const p=built.primitives[0],positions=accessor(g,[bytes],p.attributes.POSITION),indices=accessor(g,[bytes],p.indices!).flat();expect(Math.min(...positions.map(v=>v[1]))).toBe(1);expect(indices.every(i=>i>=0&&i<positions.length)).toBe(true);expect(built.placements[0].foot).toEqual(a[0].foot);expect(built.triangles).toBe(1);
 const shadow=accessor(g,[bytes],built.primitives[1].attributes.POSITION);expect(shadow.every(v=>Math.abs(v[1]-1.007)<1e-6)).toBe(true);
});
it('balances source figures across a group instead of placing identical neighbors',()=>{
 const g:any={buffers:[],bufferViews:[],accessors:[],meshes:[],nodes:[],scenes:[{nodes:[]}]},figures=Array.from({length:8},(_,i)=>({...figure,id:`source-${i>>1}-pose-${i%2}`,sourceId:`source-${i>>1}`})),tiles=new Map(figures.map(f=>[f.sourceId+'/body',{x:0,y:0,size:512}])),anchors=Array.from({length:8},(_,i)=>({...cardAnchors(quad)[0],foot:[3.5,1,i*2]}));
 const built=appendStaticFigures(new SceneDetail(g),anchors,figures,tiles,{x:0,y:1536,size:512},0,1,73),ids=built.placements.map(p=>p.figureId.split('-pose-')[0]);
 expect(ids.every((id,i)=>i===0||id!==ids[i-1])).toBe(true);for(const id of new Set(ids))expect(ids.filter(v=>v===id)).toHaveLength(2);
});
it('packs pinned source colors and alpha into one atlas and rejects altered source pixels',async()=>{
 const root=mkdtempSync(path.join(tmpdir(),'figure-atlas-'));
 try{
  const models:StaticFigure[]=[];
  for(let i=0;i<4;i++){
   const textures:StaticFigure['textures']={};for(const region of['body','head','opacity']){const file=`${i}-${region}.png`,b=await sharp({create:{width:32,height:32,channels:4,background:{r:20+i*40,g:120,b:180,alpha:region==='opacity'?.5:1}}}).png().toBuffer();writeFileSync(path.join(root,file),b);textures[region]={file,sha256:sha256(b),bytes:b.length};}models.push({...figure,id:String(i),sourceId:String(i),textures});
  }
  const atlas=await figureAtlas(models,root),raw=await sharp(atlas.png).raw().toBuffer();expect(atlas.width).toBe(2048);expect(atlas.height).toBe(2048);
  const pixel=(x:number,y:number)=>[...raw.subarray((y*2048+x)*4,(y*2048+x)*4+4)];expect(pixel(200,200)).toEqual([20,120,180,255]);expect(pixel(200,1224)[3]).toBeGreaterThan(120);expect(pixel(200,1224)[3]).toBeLessThan(135);
  writeFileSync(path.join(root,models[0].textures.body.file),'changed');await expect(figureAtlas(models,root)).rejects.toThrow();
 }finally{rmSync(root,{recursive:true,force:true});}
});
it('resamples each marked lightmap once while retaining normalized UV and node data',async()=>{
 const source=await sharp({create:{width:32,height:32,channels:3,background:{r:100,g:120,b:140}}}).png().toBuffer(),g:any={nodes:[{name:'retained',translation:[1,2,3]}],images:[{uri:'/content/routes/example/light.png'},{uri:'/content/routes/example/sign.png'}],textures:[{source:0},{source:1}],materials:[{extras:{bakedDiffuse:true},emissiveTexture:{index:0,texCoord:2}},{extras:{bakedDiffuse:true},emissiveTexture:{index:0,texCoord:2}},{pbrMetallicRoughness:{baseColorTexture:{index:1}}}],meshes:[{primitives:[{attributes:{TEXCOORD_2:9}}]}]},before=structuredClone(g);let writes=0,output:Buffer=Buffer.alloc(0);
 const edits=await resampleSavedLightmaps(g,16,()=>source,b=>{writes++;output=b;return'/content/routes/example/compact.png';});
 expect(writes).toBe(1);expect(edits[0].decodedRgbaBytesSaved).toBe((32*32-16*16)*4);expect((await sharp(output).metadata()).width).toBe(16);expect(g.nodes).toEqual(before.nodes);expect(g.meshes).toEqual(before.meshes);expect(g.materials).toEqual(before.materials);expect(g.images[1]).toEqual(before.images[1]);
});
it('preserves dark lightmap colors instead of quantizing them through an 8-bit gamma intermediate',async()=>{
 const source=await sharp({create:{width:32,height:32,channels:3,background:{r:16,g:12,b:9}}}).png().toBuffer(),g:any={images:[{uri:'/content/routes/example/dark.png'}],textures:[{source:0}],materials:[{extras:{bakedDiffuse:true},emissiveTexture:{index:0}}]};let output:Buffer=Buffer.alloc(0);
 await resampleSavedLightmaps(g,16,()=>source,b=>{output=b;return'/content/routes/example/filtered.png';});
 const pixel=[...(await sharp(output).raw().toBuffer()).subarray(0,3)];expect(pixel).toEqual([16,12,9]);
});
it('averages radiance in linear light rather than darkening a high-contrast lightmap',async()=>{
 const pixels=Buffer.alloc(32*32*3);for(let y=0;y<32;y++)for(let x=0;x<32;x++)pixels.fill((x+y)%2?255:0,(y*32+x)*3,(y*32+x)*3+3);
 const source=await sharp(pixels,{raw:{width:32,height:32,channels:3}}).png().toBuffer(),g:any={images:[{uri:'/content/routes/example/checker.png'}],textures:[{source:0}],materials:[{extras:{bakedDiffuse:true},emissiveTexture:{index:0}}]};let output:Buffer=Buffer.alloc(0);
 await resampleSavedLightmaps(g,16,()=>source,b=>{output=b;return'/content/routes/example/filtered.png';});const raw=await sharp(output).raw().toBuffer(),middle=raw[(8*16+8)*3];expect(middle).toBeGreaterThan(184);expect(middle).toBeLessThan(192);
});
