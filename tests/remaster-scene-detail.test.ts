import {it,expect} from 'vitest';
import {Matrix} from '@babylonjs/core/Maths/math.vector';
import {SceneDetail} from '../tools/remaster/sceneDetail';
import {accessor} from '../tools/remaster/railProfiles';
it('batches transformed detail by material with outward faces and compact vertex colors',()=>{
 const g:any={buffers:[],bufferViews:[],accessors:[],materials:[{name:'steel'}],meshes:[],nodes:[],scenes:[{nodes:[]}]},d=new SceneDetail(g);
 d.box([0,0,0],[2,2,2],0,Matrix.Translation(10,2,30));d.box([0,0,3],[2,2,2],0,Matrix.Translation(10,2,30));
 let binary:Buffer=Buffer.alloc(0);const result=d.finish(b=>{binary=b;return'detail.bin';});expect(result.batches).toBe(1);expect(result.triangles).toBe(24);
 const p=g.meshes[0].primitives[0],pos=accessor(g,[binary],p.attributes.POSITION),norm=accessor(g,[binary],p.attributes.NORMAL),indices=accessor(g,[binary],p.indices).flat();
 expect(g.accessors[p.attributes.COLOR_0]).toMatchObject({componentType:5121,normalized:true,count:48});
 expect(g.accessors[p.attributes.POSITION].min).toEqual([9,1,29]);expect(g.accessors[p.attributes.POSITION].max).toEqual([11,3,34]);
 for(let i=0;i<indices.length;i+=3){const [a,b,c]=indices.slice(i,i+3).map(i=>pos[i]),u=b.map((v,k)=>v-a[k]),v=c.map((n,k)=>n-a[k]),cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];expect(cross.reduce((s,n,k)=>s+n*norm[indices[i]][k],0)).toBeGreaterThan(0);}
 expect(g.scenes[0].nodes).toEqual([0]);
});
it('bakes bounded source surface shading while retaining triangle winding and original attributes',()=>{
 const g:any={buffers:[],bufferViews:[],accessors:[],materials:[{name:'wall'}],meshes:[],nodes:[],scenes:[{nodes:[]}]},d=new SceneDetail(g);
 const primitive:any={attributes:{POSITION:d.attribute([[0,0,0],[4,0,0],[0,4,0]]),NORMAL:d.attribute([[0,0,1],[0,0,1],[0,0,1]]),TEXCOORD_0:d.attribute([[0,0],[1,0],[0,1]],'VEC2')},material:0};
 d.bakeShade(primitive,[],p=>.2+p[1]/10,2);g.meshes.push({primitives:[primitive]});let b:Buffer=Buffer.alloc(0);d.finish(bytes=>{b=bytes;return'x.bin';});
 const pos=accessor(g,[b],primitive.attributes.POSITION),uv=accessor(g,[b],primitive.attributes.TEXCOORD_0);expect(pos.length).toBeGreaterThan(3);expect(g.accessors[primitive.attributes.POSITION].max).toEqual([4,4,0]);
 for(let i=0;i<pos.length;i++){expect(uv[i][0]).toBeCloseTo(pos[i][0]/4);expect(uv[i][1]).toBeCloseTo(pos[i][1]/4);}
});
