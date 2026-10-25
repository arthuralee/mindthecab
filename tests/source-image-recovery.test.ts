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
 let changed=0,rgbMismatches=0,alphaMismatches=0,expectedMasked=0;
 for(let i=0;i<original.pixels.length;i+=4){
  const pixel=i/4,x=pixel%original.width,y=Math.floor(pixel/original.width);
  const [r,g,b,a]=original.pixels.subarray(i,i+4);
  const masked=x>=16&&x<498&&y<860&&a>0&&g>=100&&g-r>=40&&g-b>=40;
  if(masked)expectedMasked++;
  for(let channel=0;channel<3;channel++)if(result.image.pixels[i+channel]!==original.pixels[i+channel])rgbMismatches++;
  if(result.image.pixels[i+3]!== (masked?0:a))alphaMismatches++;
  if(result.image.pixels[i+3]!==a)changed++;
 }
 expect(rgbMismatches).toBe(0);expect(alphaMismatches).toBe(0);
 expect(changed).toBe(expectedMasked);expect(changed).toBe(result.changedPixels);
});
