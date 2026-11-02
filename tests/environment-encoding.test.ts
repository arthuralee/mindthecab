import {it,expect} from 'vitest';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {GetEnvInfo} from '@babylonjs/core/Misc/environmentTextureTools';
import {cubeDirection,encodeEnvironment} from '../tools/remaster/encode-environment';
import {sharp} from '../tools/f-remaster/surfaces';

it('encodes saved HDR faces as a readable environment with complete RGBD mip levels',async()=>{
 const dir=mkdtempSync(path.join(tmpdir(),'saved-env-'));
 try{
  const pixels=new Float32Array(16*16*4);for(let i=0;i<pixels.length;i+=4)pixels.set([2,.5,.25,1],i);
  for(let f=0;f<6;f++)writeFileSync(path.join(dir,`probe-${f}.rgba32f`),Buffer.from(pixels.buffer));
  const env=await encodeEnvironment(dir,16,8),info=GetEnvInfo(env)!;
  expect(info.width).toBe(16);expect(info.specular.mipmaps).toHaveLength(30);
  const offset=env.indexOf(0,8)+1;
  for(const [i,mip] of info.specular.mipmaps.entries()){
   const image=sharp(env.subarray(offset+mip.position,offset+mip.position+mip.length)),meta=await image.metadata();
   expect(meta.width).toBe(Math.max(1,16>>Math.floor(i/6)));expect(meta.height).toBe(meta.width);
  }
  const first=info.specular.mipmaps[0],decoded=await sharp(env.subarray(offset+first.position,offset+first.position+first.length)).raw().toBuffer();
  const d=decoded[3]/255,linear=(n:number)=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4;
  expect(linear(decoded[0]/255)/d).toBeCloseTo(2,1);
  expect(info.irradiance?.x).toEqual([0,0,0]);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
it('uses the engine cube face order and normalized directions',()=>{
 expect(Array.from({length:6},(_,i)=>cubeDirection(i,0,0))).toEqual([[1,-0,-0],[-1,-0,0],[0,1,0],[0,-1,-0],[0,-0,1],[-0,-0,-1]]);
 expect(Math.hypot(...cubeDirection(4,.3,-.7))).toBeCloseTo(1);
});
