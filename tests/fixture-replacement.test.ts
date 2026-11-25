import {it,expect} from 'vitest';
import {replaceFixtureMaterials} from '../tools/remaster/sceneDetail';
it('replaces reviewed fitting faces on an active copy while retaining original meshes, buffers and poses',()=>{
 const g:any={buffers:[{uri:'original.bin'}],meshes:[{primitives:[{material:0,attributes:{POSITION:0}},{material:1,attributes:{POSITION:1}}]},{primitives:[{material:2,attributes:{POSITION:2}}]}],nodes:[{mesh:0,translation:[2,4,0]},{mesh:1}]},before=structuredClone(g);
 const proof=replaceFixtureMaterials(g,[1]);expect(proof).toHaveLength(1);expect(g.buffers).toEqual(before.buffers);expect(g.meshes.slice(0,2)).toEqual(before.meshes);expect(g.nodes[0].translation).toEqual([2,4,0]);expect(g.meshes[g.nodes[0].mesh].primitives).toEqual([before.meshes[0].primitives[0]]);expect(g.nodes[1]).toEqual(before.nodes[1]);
});
it('rejects a selection that removes the shell or does not match a saved source fitting',()=>{
 expect(()=>replaceFixtureMaterials({nodes:[{mesh:0}],meshes:[{primitives:[{material:0}]}]},[0])).toThrow('whole station shell');
 expect(()=>replaceFixtureMaterials({nodes:[{mesh:0}],meshes:[{primitives:[{material:0}]}]},[1])).toThrow('absent');
});
