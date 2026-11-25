import {it,expect,vi} from 'vitest';
vi.mock('../tools/f-remaster/surfaces',()=>({sharp:()=>({png:()=>({toBuffer:async()=>Buffer.from('saved-mask')})})}));
import {prepareTubeStation} from '../tools/remaster/tubeStation';
function fixture(){
 const positions=[[0,.5,0],[0,.5,25],[5,.5,0]],binary=Buffer.alloc(72);[...positions.flat(),...positions.flatMap(()=>[0,1,0])].forEach((v,i)=>binary.writeFloatLE(v,i*4));
 const g={buffers:[{uri:'/source.bin',byteLength:72}],bufferViews:[{buffer:0,byteLength:36},{buffer:0,byteOffset:36,byteLength:36}],accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3'},{bufferView:1,componentType:5126,count:3,type:'VEC3'}],images:[],textures:[],samplers:[{}],materials:[{pbrMetallicRoughness:{baseColorFactor:[1,1,1,1]},extensions:{KHR_materials_unlit:{}}}],nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1},material:0}]}],scenes:[{nodes:[0]}],scene:0};return{g,binary};
}
it('mirrors offline emitters toward the reviewed platform side without moving source geometry',async()=>{
 const left=fixture(),right=fixture(),source=Buffer.from(left.binary),base={bakeMaterials:[0],radialMaterials:[],floorMaterials:[0]},asset=()=>'/saved.bin';
 const a=await prepareTubeStation(left.g,[left.binary],{...base,platformSide:-1},asset),b=await prepareTubeStation(right.g,[right.binary],{...base,platformSide:1},asset);
 expect(a.fixtures.length).toBeGreaterThan(0);expect(b.fixtures).toEqual(a.fixtures.map(f=>({...f,position:[-f.position[0],f.position[1],f.position[2]],...(f.direction?{direction:[f.direction[0]===0?0:-f.direction[0],f.direction[1],f.direction[2]]}:{})})));
 expect(left.binary).toEqual(source);expect(right.binary).toEqual(source);expect(left.g.nodes[0]).toEqual({mesh:0});expect(right.g.nodes[0]).toEqual({mesh:0});expect(left.g.meshes[0].primitives[0].attributes.POSITION).toBe(0);
});
it('authors continuous fittings and dark cable detail with mirrored long area emitters',async()=>{
 const left=fixture(),right=fixture(),source=Buffer.from(left.binary),base={bakeMaterials:[0],radialMaterials:[],floorMaterials:[0],lightingStyle:'continuous' as const},asset=()=>'/saved.bin';
 const a=await prepareTubeStation(left.g,[left.binary],{...base,platformSide:-1},asset),b=await prepareTubeStation(right.g,[right.binary],{...base,platformSide:1},asset);
 expect(a.fixtures).toHaveLength(60);expect(a.fixtures.every(f=>f.size[1]===4.6)).toBe(true);
 expect(b.fixtures).toEqual(a.fixtures.map(f=>({...f,position:[-f.position[0],f.position[1],f.position[2]],...(f.direction?{direction:[f.direction[0]===0?0:-f.direction[0],f.direction[1],f.direction[2]]}:{})})));
 expect(left.g.materials.some((m:any)=>m.name==='Saved dark cable tray')).toBe(true);expect(left.binary).toEqual(source);expect(left.g.nodes[0]).toEqual({mesh:0});
});
