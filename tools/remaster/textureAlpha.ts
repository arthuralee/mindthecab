/** Preserve a source atlas's entire normalized alpha envelope without aspect-ratio cropping. */
export function withAtlasAlpha(rgb:Buffer,width:number,height:number,alpha:Buffer,sourceWidth:number,sourceHeight:number){
 if(![width,height,sourceWidth,sourceHeight].every(n=>Number.isSafeInteger(n)&&n>0)||rgb.length!==width*height*3||alpha.length!==sourceWidth*sourceHeight)throw Error('Invalid atlas channel dimensions');
 const out=Buffer.alloc(width*height*4);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=y*width+x,j=i*4;rgb.copy(out,j,i*3,i*3+3);
  out[j+3]=alpha[Math.floor(y*sourceHeight/height)*sourceWidth+Math.floor(x*sourceWidth/width)];
 }
 return out;
}
