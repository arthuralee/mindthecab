import {describe,it,expect} from 'vitest';
import {deflateRawSync} from 'node:zlib';
import {parseDirectX} from '../src/import/directX';
const mesh=`xof 0303txt 0032
Header {1;0;1;}
Mesh { 3; 0;0;0;, 1;0;0;, 0;1;0;; 1;3;0,1,2;;
 MeshMaterialList {1;1;0;; Material {1;0.5;0.25;1;;0;0;0;0;;0;0;0;;TextureFilename {"face.png";}}}
 MeshTextureCoords {3;0;0;,1;0;,0;1;;}
}`;
describe('static DirectX import',()=>{
 it('retains source vertices, face winding, UVs and material texture',()=>{
  const [m]=parseDirectX(Buffer.from(mesh));expect(m.vertices.map(v=>v.position)).toEqual([[0,0,0],[1,0,0],[0,1,0]]);
  expect(m.vertices.map(v=>v.uv)).toEqual([[0,0],[1,0],[0,1]]);expect(m.faces[0]).toMatchObject({indices:[0,1,2],material:{color:[1,.5,.25,1],texture:'face.png'}});
 });
 it('decodes the same geometry from binary and MSZIP X containers',()=>{
  const u16=(v:number)=>{const b=Buffer.alloc(2);b.writeUInt16LE(v);return b;},u32=(v:number)=>{const b=Buffer.alloc(4);b.writeUInt32LE(v);return b;};
  const name=(value:string)=>Buffer.concat([u16(1),u32(value.length),Buffer.from(value)]);
  const ints=(values:number[])=>Buffer.concat([u16(6),u32(values.length),...values.map(u32)]);
  const floats=Buffer.alloc(36);[0,0,0,1,0,0,0,1,0].forEach((v,i)=>floats.writeFloatLE(v,i*4));
  const binary=Buffer.concat([name('Mesh'),u16(10),ints([3]),u16(7),u32(9),floats,ints([1,3,0,1,2]),u16(11)]);
  const plain=Buffer.concat([Buffer.from('xof 0303bin 0032'),binary]);
  const compressed=Buffer.concat([Buffer.from('CK'),deflateRawSync(binary)]);
  const zip=Buffer.concat([Buffer.from('xof 0303bzip0032'),u32(binary.length+16),u16(binary.length),u16(compressed.length),compressed]);
  const expected=parseDirectX(plain);expect(parseDirectX(zip)).toEqual(expected);expect(expected[0].faces[0].indices).toEqual([0,1,2]);
  const broken=Buffer.from(zip);broken[24]=0;expect(()=>parseDirectX(broken)).toThrow('MSZIP');
 });
 it('rejects unsupported templates and invalid geometry instead of publishing a guessed mesh',()=>{
  expect(()=>parseDirectX(Buffer.from('xof 0303txt 0032\nFrame { Mesh {} }'))).toThrow('unsupported X template Frame');
  expect(()=>parseDirectX(Buffer.from(mesh.replace('3;0,1,2','3;0,1,9')))).toThrow('invalid X face');
 });
});
