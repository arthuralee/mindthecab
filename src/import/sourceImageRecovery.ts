import {createHash} from 'node:crypto';
import type {RgbaImage} from './image';

export const KTRAIN_EMERGENCY_PANE_SHA256='cf38f84a29d036a6b4c9dbb007c7a03a42f6c9744b7dc09a15e436ce4679d842';
export const KTRAIN_EMERGENCY_PANE_RECOVERY='K-Train emergency-door pane: hash-scoped green matte recovered as transparency; grey frame and lower door retained. Source '+KTRAIN_EMERGENCY_PANE_SHA256;
/** Explicit source quirk authorized in the visual audit. Never applies a global green key. */
export function recoverSourceImage(image:RgbaImage,sourcePath:string,sourceBytes:Uint8Array):{image:RgbaImage;diagnostic?:string;changedPixels:number}{
 const normalized=sourcePath.replaceAll('\\','/').toLowerCase();
 if(!normalized.endsWith('/exterior/cab/em1.png')||createHash('sha256').update(sourceBytes).digest('hex')!==KTRAIN_EMERGENCY_PANE_SHA256)return {image,changedPixels:0};
 if(image.width!==512||image.height!==1024)throw Error('Known K-Train emergency-door image dimensions changed');
 const pixels=new Uint8Array(image.pixels);let changedPixels=0;
 // The reviewed pane occupies the upper door. The neutral jambs and black lower
 // door never satisfy this mask; this also retains their antialiased boundaries.
 for(let y=0;y<860;y++)for(let x=16;x<498;x++){
  const i=(y*image.width+x)*4,[r,g,b,a]=pixels.subarray(i,i+4);
  if(a>0&&g>=100&&g-r>=40&&g-b>=40){pixels[i+3]=0;changedPixels++;}
 }
 return {image:{...image,pixels},diagnostic:KTRAIN_EMERGENCY_PANE_RECOVERY,changedPixels};
}
