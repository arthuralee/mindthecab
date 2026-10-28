import {it,expect} from 'vitest';
import {withAtlasAlpha} from '../tools/remaster/textureAlpha';
it('keeps every source aperture at the same UV position when a square atlas becomes a wide one',()=>{
 const rgb=Buffer.alloc(8*4*3,91),alpha=Buffer.from([0,64,128,255]),out=withAtlasAlpha(rgb,8,4,alpha,2,2);
 const row=(y:number)=>Array.from({length:8},(_,x)=>out[(y*8+x)*4+3]);
 expect(row(0)).toEqual([0,0,0,0,64,64,64,64]);expect(row(3)).toEqual([128,128,128,128,255,255,255,255]);
 for(let i=0;i<32;i++)expect([...out.subarray(i*4,i*4+3)]).toEqual([91,91,91]);
});
it('rejects mismatched channels rather than emitting an opaque or cropped atlas',()=>{
 expect(()=>withAtlasAlpha(Buffer.alloc(6),2,2,Buffer.alloc(4),2,2)).toThrow('Invalid atlas channel dimensions');
});
