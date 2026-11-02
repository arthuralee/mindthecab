/** Saved Blender HDR cube -> Babylon v2 RGBD environment, with offline GGX mip convolution. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {sharp} from '../f-remaster/surfaces';
type V=[number,number,number];
const unit=(v:V):V=>{const l=Math.hypot(...v);return v.map(n=>n/l) as V;};
const cross=(a:V,b:V):V=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export function cubeDirection(face:number,u:number,v:number):V{return unit(([[1,-v,-u],[-1,-v,u],[u,1,v],[u,-1,-v],[u,-v,1],[-u,-v,-1]] as V[])[face]);}
function sample(faces:Float32Array[],v:V,size:number){
 const [x,y,z]=v,a=Math.abs(x),b=Math.abs(y),c=Math.abs(z);let f,u,w;
 if(a>=b&&a>=c){f=x>=0?0:1;u=(x>=0?-z:z)/a;w=-y/a;}else if(b>=c){f=y>=0?2:3;u=x/b;w=(y>=0?z:-z)/b;}else{f=z>=0?4:5;u=(z>=0?x:-x)/c;w=-y/c;}
 const px=Math.min(size-1,Math.max(0,Math.floor((u+1)*.5*size))),py=Math.min(size-1,Math.max(0,Math.floor((w+1)*.5*size))),i=(py*size+px)*4;return [faces[f][i],faces[f][i+1],faces[f][i+2]] as V;
}
const gamma=(v:number)=>v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055;
export async function encodeEnvironment(directory:string,size=256,samples=64){
 assert(size>=16&&Number.isInteger(Math.log2(size)),'Power-of-two cube required');
 const faces=Array.from({length:6},(_,i)=>{const b=readFileSync(path.join(directory,`probe-${i}.rgba32f`));assert.equal(b.length,size*size*16);const a=new Float32Array(b.buffer,b.byteOffset,b.length/4);assert(a.every(Number.isFinite));return a;});
 const images:Buffer[]=[],mipmaps:{length:number;position:number}[]=[];let position=0;
 for(let level=0;level<=Math.log2(size);level++){
  const width=Math.max(1,size>>level),rough=level/Math.log2(size),alpha=Math.max(.001,rough*rough);
  for(let face=0;face<6;face++){
   const rgba=Buffer.alloc(width*width*4);
   for(let y=0;y<width;y++)for(let x=0;x<width;x++){
    const n=cubeDirection(face,(x+.5)/width*2-1,(y+.5)/width*2-1);let color:V;
    if(level===0)color=sample(faces,n,size);
    else{
     const tangent=unit(cross(Math.abs(n[1])>.95?[1,0,0]:[0,1,0],n)),bitangent=cross(n,tangent);color=[0,0,0];let weight=0;
     for(let j=0;j<samples;j++){
      const u=(j+.5)/samples,v=((j*.618033988749895)%1),phi=2*Math.PI*v,ct=Math.sqrt((1-u)/(1+(alpha*alpha-1)*u)),st=Math.sqrt(1-ct*ct);
      const h=n.map((a,i)=>tangent[i]*Math.cos(phi)*st+bitangent[i]*Math.sin(phi)*st+a*ct) as V,dot=n.reduce((s,a,i)=>s+a*h[i],0),l=h.map((a,i)=>2*dot*a-n[i]) as V,w=Math.max(0,n.reduce((s,a,i)=>s+a*l[i],0));if(w===0)continue;
      const c=sample(faces,l,size);for(let k=0;k<3;k++)color[k]+=c[k]*w;weight+=w;
     }color=color.map(c=>c/Math.max(weight,1e-5)) as V;
    }
    const max=Math.max(...color,1e-6),d=Math.min(1,Math.floor(Math.max(255/max,1))/255),i=(y*width+x)*4;
    for(let k=0;k<3;k++)rgba[i+k]=Math.round(Math.min(1,Math.max(0,gamma(color[k]*d)))*255);rgba[i+3]=Math.round(d*255);
   }
   const png:Buffer=await sharp(rgba,{raw:{width,height:width,channels:4}}).png().toBuffer();images.push(png);mipmaps.push({length:png.length,position});position+=png.length;
  }
 }
 // Diffuse transport is baked separately; suppress a second irradiance contribution.
 const zero=[0,0,0],info={version:2,width:size,imageType:'image/png',irradiance:{x:zero,y:zero,z:zero,xx:zero,yy:zero,zz:zero,xy:zero,yz:zero,zx:zero},specular:{mipmaps,lodGenerationScale:.8}};
 return Buffer.concat([Buffer.from([0x86,0x16,0x87,0x96,0xf6,0xd6,0x96,0x36]),Buffer.from(JSON.stringify(info)+'\0'),...images]);
}
