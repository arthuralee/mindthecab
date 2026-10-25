import {it,expect} from 'vitest';
import {recoverSourceImage} from '../src/import/sourceImageRecovery';
import {decodePng} from '../src/import/png';
import {existsSync,readFileSync} from 'node:fs';
const source='reference-content/library/Trains/Tseung Kwan O Line K-Train 25m (A301-302)/exterior/cab/em1.png';
it('does not key unrelated green images or a changed source',()=>{
 const image={width:1,height:1,pixels:new Uint8Array([0,255,0,255])};
 expect(recoverSourceImage(image,'other/em1.png',new Uint8Array()).image).toBe(image);
 expect(recoverSourceImage(image,'train/exterior/cab/em1.png',new Uint8Array()).changedPixels).toBe(0);
});
it.skipIf(!existsSync(source))('recovers only the reviewed source matte and preserves every other pixel and RGB channel',()=>{
 const bytes=readFileSync(source),original=decodePng(bytes),result=recoverSourceImage(original,source,bytes);
 expect(result.changedPixels).toBeGreaterThan(300000);expect(result.diagnostic).toContain('hash-scoped');
 let changed=0;for(let i=0;i<original.pixels.length;i+=4){expect(result.image.pixels.subarray(i,i+3)).toEqual(original.pixels.subarray(i,i+3));if(result.image.pixels[i+3]!==original.pixels[i+3]){changed++;expect(result.image.pixels[i+3]).toBe(0);}else expect(result.image.pixels[i+3]).toBe(original.pixels[i+3]);}
 expect(changed).toBe(result.changedPixels);
});
