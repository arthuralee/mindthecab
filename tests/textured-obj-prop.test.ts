import {it,expect} from 'vitest';
import {parseTexturedObj} from '../tools/authored/textured-obj-prop';
const geometry='v 0 0 0\nv 1 0 0\nv 0 1 0\nvt 0 0\nvt 1 0\nvt 0 1\nvn 0 0 1\nusemtl body\n';
it('retains UV and normal indices and resolves relative indices at the face declaration',()=>{
 const parsed=parseTexturedObj(geometry+'f -3/-3/-1 -2/-2/-1 -1/-1/-1\nv 99 99 99\n',['body']);
 expect(parsed.faces.get('body')).toEqual([['1/1/1','2/2/1','3/3/1']]);
 expect(parsed.vt).toEqual([[0,0],[1,0],[0,1]]);expect(parsed.vn).toEqual([[0,0,1]]);
});
it('ignores untrusted material-library references but requires explicit material ownership',()=>{
 expect(parseTexturedObj('mtllib ../../private.mtl\n'+geometry+'f 1/1/1 2/2/1 3/3/1',['body']).faces.size).toBe(1);
 expect(()=>parseTexturedObj(geometry+'f 1/1/1 2/2/1 3/3/1',[])).toThrow('Unmapped');
});
it('rejects absent UVs, invalid coordinates, out-of-range indices and unsupported polygons',()=>{
 for(const face of ['f 1//1 2//1 3//1','f 0/1/1 2/2/1 3/3/1','f 4/1/1 2/2/1 3/3/1','f 1/1/1 2/2/1 3/3/1 1/1/1'])expect(()=>parseTexturedObj(geometry+face,['body'])).toThrow();
 expect(()=>parseTexturedObj('v NaN 0 0\n'+geometry,['body'])).toThrow('coordinate');
});
