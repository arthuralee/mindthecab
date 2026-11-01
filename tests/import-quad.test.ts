import {describe,expect,it} from 'vitest';
import {crossedQuadOrder} from '../src/import/quad';
import {parseB3d} from '../src/import/b3d';
import {toGltf} from '../src/import/gltf';
import {accessor} from '../tools/remaster/railProfiles';

describe('source crossed quadrilateral recovery', () => {
  it.each([
    [[0,0,0],[0,1,0],[1,0,0],[1,1,0]],
    [[0,0,0],[1,1,0],[0,1,0],[1,0,0]],
  ])('repairs either crossing while preserving the first triangle facing and corner UVs', (...points) => {
    const mesh = parseB3d('[MeshBuilder]\n'+points.map(p=>'Vertex '+p.join(',')).join('\n')+'\nFace2 0,1,2,3\n'+points.map((_,i)=>`Coordinates ${i},${i/3},${i/7}`).join('\n'));
    const before = structuredClone(mesh); let repairs = 0;
    const result = toGltf(mesh,()=>undefined,()=>repairs++),g=result.json as any,buffers=[Buffer.from(result.binary)];
    const primitive=g.meshes[0].primitives[0];
    const positions=accessor(g,buffers,primitive.attributes.POSITION),normals=accessor(g,buffers,primitive.attributes.NORMAL),uv=accessor(g,buffers,primitive.attributes.TEXCOORD_0);
    expect(repairs).toBe(1);expect(mesh).toEqual(before);expect(positions).toHaveLength(6);
    expect(normals.every(n=>n.every((v,i)=>Math.abs(v-normals[0][i])<1e-6))).toBe(true);
    const facing=(points[1][0]-points[0][0])*(points[2][1]-points[0][1])-(points[1][1]-points[0][1])*(points[2][0]-points[0][0]);
    expect(normals[0][2]).toBe(Math.sign(facing));
    const order=crossedQuadOrder(points)!;
    expect(crossedQuadOrder(order.map(i=>points[i]))).toBeUndefined();
    for(let i=0;i<positions.length;i++){
      const corner=points.findIndex(p=>p[0]===-positions[i][0]&&p[1]===positions[i][1]&&p[2]===positions[i][2]);
      expect(uv[i][0]).toBeCloseTo(corner/3);expect(uv[i][1]).toBeCloseTo(corner/7);
    }
  });
  it('handles translated, rotated and differently scaled planes',()=>{
    for(const size of [.001,1,1e6]){
      const p=[[0,0,0],[0,1,0],[1,0,0],[1,1,0]].map(([x,y,z])=>[500+x*size,-100+y*size/Math.SQRT2,200+y*size/Math.SQRT2]);
      expect(crossedQuadOrder(p)).toEqual([0,1,3,2]);
    }
  });
  it('does not reinterpret valid, concave, noncoplanar, repeated or collinear corners',()=>{
    for(const p of [
      [[0,0,0],[0,1,0],[1,1,0],[1,0,0]],
      [[0,0,0],[1,0,0],[.2,.2,0],[0,1,0]],
      [[0,0,0],[0,1,0],[1,0,0],[1,1,.01]],
      [[0,0,0],[0,1,0],[1,0,0],[0,0,0]],
      [[0,0,0],[1,0,0],[2,0,0],[3,0,0]],
    ])expect(crossedQuadOrder(p)).toBeUndefined();
    expect(crossedQuadOrder([[0,0,0],[1,0,0],[1,1,0]])).toBeUndefined();
  });
});
