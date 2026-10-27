import {it,expect} from 'vitest';
import {groundMesh} from '../tools/f-remaster/ground';
import {accessor} from '../tools/remaster/railProfiles';
it('keeps gravel readable on both a horizontal bed and its vertical edge without changing geometry',()=>{
 const positions=[0,0,0,1,0,0,0,0,1,0,0,0,0,1,0,0,0,1],normals=[0,1,0,0,1,0,0,1,0,1,0,0,1,0,0,1,0,0],original=Buffer.alloc((positions.length+normals.length+12)*4);
 [...positions,...normals,...Array(12).fill(0)].forEach((v,i)=>original.writeFloatLE(v,i*4));
 const g:any={buffers:[{uri:'geometry.bin',byteLength:original.length}],bufferViews:[{buffer:0,byteOffset:0,byteLength:72},{buffer:0,byteOffset:72,byteLength:72},{buffer:0,byteOffset:144,byteLength:48}],accessors:[{bufferView:0,componentType:5126,type:'VEC3',count:6},{bufferView:1,componentType:5126,type:'VEC3',count:6},{bufferView:2,componentType:5126,type:'VEC2',count:6}],images:[{uri:'old.png'}],textures:[{source:0}],materials:[{pbrMetallicRoughness:{baseColorTexture:{index:0},baseColorFactor:[.5,.5,.5,.7]}}],meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1,TEXCOORD_0:2},material:0}]}]};
 const before=Buffer.from(original);let delivery:Buffer=Buffer.alloc(0);
 const result=groundMesh(g,'/content/bed.gltf',()=>original,new Map([['/content/old.png',{url:'/content/fine.png',gain:[.5,.5,.5]}]]),(_,b)=>{delivery=b;return '/content/uv.bin';});
 expect(result).toBeTruthy();expect(original.equals(before)).toBe(true);expect(g.meshes[0].primitives).toHaveLength(1);expect(g.materials).toHaveLength(1);expect(g.materials[0].pbrMetallicRoughness.baseColorFactor).toEqual([.25,.25,.25,.7]);
 const uv=accessor(g,[original,delivery],g.meshes[0].primitives[0].attributes.TEXCOORD_0),area=(i:number)=>Math.abs((uv[i+1][0]-uv[i][0])*(uv[i+2][1]-uv[i][1])-(uv[i+1][1]-uv[i][1])*(uv[i+2][0]-uv[i][0]));
 expect(area(0)).toBeGreaterThan(.4);expect(area(3)).toBeGreaterThan(.4);
});
