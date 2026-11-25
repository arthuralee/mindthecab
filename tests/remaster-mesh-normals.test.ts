import {it,expect} from 'vitest';
import {rebuildMeshNormals} from '../tools/remaster/meshNormals';

function fixture(positions:number[][]){
 const values=positions.flat(),normals=positions.flatMap((_,i)=>[0,i%2?-1:1,0]),bytes=Buffer.alloc((values.length+normals.length)*4);
 [...values,...normals].forEach((n,i)=>bytes.writeFloatLE(n,i*4));
 const g={buffers:[{byteLength:bytes.length}],bufferViews:[{buffer:0,byteOffset:0,byteLength:values.length*4},{buffer:0,byteOffset:values.length*4,byteLength:normals.length*4}],accessors:[{bufferView:0,componentType:5126,count:positions.length,type:'VEC3'},{bufferView:1,componentType:5126,count:positions.length,type:'VEC3'}]};
 return{g,bytes,primitive:{attributes:{POSITION:0,NORMAL:1}}};
}
it('repairs alternating legacy normals without changing positions, buffers or triangle order',()=>{
 const f=fixture([[0,0,0],[0,0,1],[1,0,0],[1,0,0],[0,0,1],[1,0,1]]),before=Buffer.from(f.bytes);let saved:number[][]=[];
 const result=rebuildMeshNormals(f.g,[f.bytes],f.primitive,n=>{saved=n;return 2;});
 expect(result.reversedCorners).toBe(3);expect(saved.every(n=>n[0]===0&&n[1]===1&&n[2]===0)).toBe(true);
 expect(f.primitive.attributes).toEqual({POSITION:0,NORMAL:2});expect(f.bytes).toEqual(before);
});
it('uses reviewed inward radial normals for a circular lining and rejects an unrelated surface',()=>{
 const f=fixture([[1,0,0],[0,1,1],[0,1,0],[1,0,0],[1,0,1],[0,1,1]]);let saved:number[][]=[];
 rebuildMeshNormals(f.g,[f.bytes],f.primitive,n=>{saved=n;return 2;},[0,0]);
 expect(saved[0]).toEqual([-1,0,0]);expect(saved[1]).toEqual([0,-1,0]);
 const bad=fixture([[1,0,0],[0,4,1],[0,1,0]]);
 expect(()=>rebuildMeshNormals(bad.g,[bad.bytes],bad.primitive,()=>2,[0,0])).toThrow('noncircular');
});
