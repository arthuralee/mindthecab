import {it,expect} from 'vitest';
import {platformLightGrid,platformPointCovered,addPlatformCoverage,defaultPlatformLighting,type Triangle} from '../tools/remaster/stationPlatformLights';
import {restoreStaticBakeNodes} from '../tools/remaster/prepare-station-relighting';
import {SceneDetail} from '../tools/remaster/sceneDetail';
import {Matrix} from '@babylonjs/core/Maths/math.vector';
const rectangle=(x0:number,x1:number,z0:number,z1:number,y:number):Triangle[]=>[[[x0,y,z0],[x1,y,z0],[x1,y,z1]],[[x0,y,z0],[x1,y,z1],[x0,y,z1]]];
it('covers a deep platform and clips lights to both floor and ceiling, including gaps',()=>{
 const t=[...rectangle(2,22,0,25,1),...rectangle(2,10,0,25,4),...rectangle(14,22,0,25,4)],points=platformLightGrid(t,1,4,defaultPlatformLighting);
 expect(points.some(([x])=>x===20)).toBe(true);expect(points.some(([x])=>x===12)).toBe(false);expect(points.length).toBe(20);
 const reversed=t.map(v=>[v[2],v[1],v[0]] as Triangle);expect(platformLightGrid(reversed,1,4,defaultPlatformLighting)).toEqual(points);
});
it('does not light a roof over a missing floor or spill outside either footprint',()=>{
 const points=platformLightGrid([...rectangle(-20,-12,0,10,1),...rectangle(-8,-4,0,10,1),...rectangle(-18,0,0,5,4)],1,4,defaultPlatformLighting);
 expect(points).toEqual([[-18,2.5],[-14,2.5],[-6,2.5]]);
 expect(()=>platformLightGrid(rectangle(0,10,0,10,1),1,4,defaultPlatformLighting)).toThrow('Missing paired');
 expect(()=>platformLightGrid([],1,4,{...defaultPlatformLighting,spacingX:0})).toThrow('Invalid platform');
});
it('lights narrow supported roof strips while retaining a stairwell opening missed by the regular grid',()=>{
 const triangles=[...rectangle(2,10,0,25,1),...rectangle(-2,3,0,25,5),...rectangle(5,5.6,0,25,5)],points=platformLightGrid(triangles,1,5,defaultPlatformLighting);
 expect(points.length).toBe(10);expect(points.some(([x])=>x>2&&x<3)).toBe(true);expect(points.some(([x])=>x>5&&x<5.6)).toBe(true);expect(points.every(([x,z])=>platformPointCovered(triangles,x,z,1,5))).toBe(true);expect(points.some(([x])=>x>3&&x<5)).toBe(false);
 const partial=[...rectangle(2,10,0,25,1),...rectangle(2,6,0,10,5),...rectangle(2,3,10,25,5),...rectangle(5,5.6,10,25,5)],rows=platformLightGrid(partial,1,5,defaultPlatformLighting);expect(rows.filter(([,z])=>z>10)).toHaveLength(6);
});
it('clips end fittings to the covered source platform and mirrors the existing light rows',()=>{
 const triangles=[...rectangle(-6,-2,5,20,1),...rectangle(-6,-2,5,20,5)];
 expect(platformPointCovered(triangles,-4,2.5,1,5)).toBe(false);expect(platformPointCovered(triangles,-4,7.5,1,5)).toBe(true);
 const values=triangles.flat(),bytes=Buffer.alloc(values.length*12);values.flat().forEach((v,i)=>bytes.writeFloatLE(v,i*4));
 const g:any={buffers:[{byteLength:bytes.length}],bufferViews:[{buffer:0,byteLength:bytes.length}],accessors:[{bufferView:0,componentType:5126,count:values.length,type:'VEC3'}]},mesh={primitives:[{attributes:{POSITION:0}}]},fixtures:any[]=[];
 const result=addPlatformCoverage(g,mesh,[bytes],new SceneDetail(g),Matrix.Identity(),0,{floorHeight:1,ceilingHeight:5,lightColor:[1,1,1],platformSide:-1},100,fixtures);
 expect(result.addedDownlights).toBe(0);expect(result.ceilingFills).toBe(6);expect(fixtures.every(f=>f.position[0]>2&&f.position[0]<6&&f.position[2]>=5&&f.position[2]<=20)).toBe(true);
});
it('restores only pinned static meshes while retaining figure/door mesh identities and rejects drift',()=>{
 const prepared={nodes:[{name:'wall',mesh:0,translation:[0,0,25]},{name:'door/right',mesh:1},{name:'passengers',mesh:2}],meshes:[{primitives:[{material:0}]},{primitives:[]},{primitives:[]}]},g=structuredClone(prepared);
 g.meshes.push({primitives:[{material:3}]});g.nodes[0].mesh=3;restoreStaticBakeNodes(g,prepared,[0],[1]);expect(g.nodes).toEqual(prepared.nodes);
 expect(()=>restoreStaticBakeNodes(g,prepared,[1],[1])).toThrow('Moving node');
 g.nodes[0].translation=[0,0,26];expect(()=>restoreStaticBakeNodes(g,prepared,[0],[1])).toThrow('Changed saved bake node pose');
 g.nodes[0].translation=[0,0,25];g.meshes[0].primitives[0].material=4;expect(()=>restoreStaticBakeNodes(g,prepared,[0],[1])).toThrow('Changed retained pre-bake geometry');
});
