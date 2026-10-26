/** Offline assembly of an ImageGen upper outpaint and the immutable source photograph. */
import type {RgbaImage} from '../../src/import/image';
export const PHOTO_EXTENSION=240;
function opaque(image:RgbaImage,x:number,y:number){const i=(y*image.width+x)*4,p=image.pixels;return p[i+3]>127&&!(p[i]===0&&p[i+1]===0&&p[i+2]===255);}
function edges(image:RgbaImage,y:number){const result:number[]=[];let prior=false;for(let x=0;x<image.width;x++){const next=opaque(image,x,y);if(next!==prior){result.push(x);prior=next;}}if(result.length!==4)throw Error(`Expected two photographic pillars/four window edges at row ${y}; got ${result}`);return result;}
/** Register each generated upper scanline to the source window-edge perspective.
 * Only the new strip is resampled. All original RGBA bytes are copied unchanged. */
export function assemblePhotoExtension(source:RgbaImage,generated:RgbaImage):RgbaImage {
 if(source.width!==1280||source.height!==720)throw Error('Unexpected R46 source photograph size');
 if(Math.abs(generated.width/generated.height-4/3)>.01)throw Error('Upper outpaint must have a 4:3 canvas');
 const width=source.width,height=source.height+PHOTO_EXTENSION,pixels=new Uint8Array(width*height*4),boundary=edges(source,0),lower=edges(source,60);
 for(let y=0;y<PHOTO_EXTENSION;y++){
  const sy=Math.min(generated.height-1,Math.floor(y*generated.height/height));
  const input=[0,...edges(generated,sy),generated.width];
  const output=[0,...boundary.map((x,i)=>x+(lower[i]-x)*(y-PHOTO_EXTENSION)/60),width];
  for(let x=0;x<width;x++){
   let segment=0;while(segment<output.length-2&&x>=output[segment+1])segment++;
   const sx=Math.max(0,Math.min(generated.width-1,Math.floor(input[segment]+(x-output[segment])/(output[segment+1]-output[segment])*(input[segment+1]-input[segment]))));
   const from=(sy*generated.width+sx)*4,to=(y*width+x)*4;
   for(let c=0;c<4;c++)pixels[to+c]=generated.pixels[from+c];
  }
 }
 // Correct colour at the join without stretching a single source row into a band.
 const last=pixels.slice((PHOTO_EXTENSION-1)*width*4,PHOTO_EXTENSION*width*4);
 const delta=new Float32Array(width*3);
 for(let x=0;x<width;x++)for(let c=0;c<3;c++){
  let sum=0,count=0;for(let q=Math.max(0,x-12);q<=Math.min(width-1,x+12);q++)if(opaque(source,q,0)&&last[q*4+3]>127){sum+=source.pixels[q*4+c]-last[q*4+c];count++;}
  delta[x*3+c]=count?sum/count:0;
 }
 for(let y=PHOTO_EXTENSION-80;y<PHOTO_EXTENSION;y++)for(let x=0;x<width;x++){
  const i=(y*width+x)*4,weight=(y-(PHOTO_EXTENSION-80))/79;
  if(opaque(source,x,0)&&pixels[i+3]>127&&last[x*4+3]>127)for(let c=0;c<3;c++)pixels[i+c]=Math.max(0,Math.min(255,Math.round(pixels[i+c]+weight*delta[x*3+c])));
 }
 // A short mirrored source-edge guard preserves the photo's grain and fine
 // vertical seams at the join; generated art fades in above it. Only new rows change.
 for(let y=PHOTO_EXTENSION-48;y<PHOTO_EXTENSION;y++){
  const row=PHOTO_EXTENSION-1-y,input=[0,...edges(source,row),width];
  const target=[0,...boundary.map((x,i)=>x+(lower[i]-x)*(y-(PHOTO_EXTENSION-1))/60),width];
  const weight=(y-(PHOTO_EXTENSION-48))/47;
  for(let x=0;x<width;x++){
   let segment=0;while(segment<target.length-2&&x>=target[segment+1])segment++;
   const sx=Math.max(0,Math.min(width-1,Math.floor(input[segment]+(x-target[segment])/(target[segment+1]-target[segment])*(input[segment+1]-input[segment]))));
   const from=(row*width+sx)*4,to=(y*width+x)*4;
   if(opaque(source,sx,row)&&pixels[to+3]>127){for(let c=0;c<3;c++)pixels[to+c]=Math.round(pixels[to+c]*(1-weight)+source.pixels[from+c]*weight);pixels[to+3]=Math.round(pixels[to+3]*(1-weight)+255*weight);}
  }
 }
 pixels.set(source.pixels,PHOTO_EXTENSION*width*4);
 return{width,height,pixels};
}
export function extendSourcePanel<T extends {cab?:any}>(panel:T,backgroundId:string):T {
 const output=structuredClone(panel),cab=output.cab;
 if(!cab||cab.viewport.width!==1280||cab.viewport.height!==720||cab.sourcePanel)throw Error('Unexpected source R46 panel projection; review before extending');
 cab.viewport.height+=PHOTO_EXTENSION;cab.fit='width-bottom';
 for(const element of cab.elements){element.position[1]+=PHOTO_EXTENSION;if(element.id==='background'){element.position[1]=0;element.image={...element.image,assetId:backgroundId};delete element.image.nightAssetId;}}
 return output;
}
