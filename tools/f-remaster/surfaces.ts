/** Original code-authored ceramic and steel artwork; exact signs and mosaics are never redrawn. */
import {createRequire} from 'node:module';
import {homedir} from 'node:os';
import path from 'node:path';
const require=createRequire(import.meta.url);
export const sharp=require(process.env.REMASTER_SHARP_MODULE??path.join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp'));
const clamp=(n:number)=>Math.max(0,Math.min(255,Math.round(n)));
const noise=(x:number,y:number,seed=1)=>{let n=Math.imul(x+seed*937,374761393)^Math.imul(y+seed*233,668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;};
export async function ceramic(width:number,height:number,cell=8) {
 const scale=4,w=width*scale,h=height*scale,b=Buffer.alloc(w*h*3);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const u=x/(cell*scale),v=y/(cell*scale),edge=Math.min(u%1,1-u%1,v%1,1-v%1),variation=noise(Math.floor(u),Math.floor(v),15)*5-2.5;
  const grout=edge<.045,bevel=edge<.075;
  const value=(grout?161:bevel?204:215)+variation+(noise(x,y,21)-.5)*(grout?5:1.8);
  const i=(y*w+x)*3;b[i]=clamp(value+1);b[i+1]=clamp(value);b[i+2]=clamp(value-3);
 }
 return sharp(b,{raw:{width:w,height:h,channels:3}}).png().toBuffer() as Promise<Buffer>;
}
export async function steel(width:number,height:number,color:number[],variant:string) {
 const factor=Math.min(4,512/Math.max(width,height)),w=Math.max(16,Math.round(width*factor)),h=Math.max(16,Math.round(height*factor)),b=Buffer.alloc(w*h*3);
 const side=/side/i.test(variant),rows=Math.max(3,Math.round(height/22));
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const u=x/w,v=y/h,rust=(noise(Math.floor(x/5),Math.floor(y/7),12)>.985?-.05:0),grain=(noise(x,y,4)-.5)*.025;
  const edge=Math.min(u,1-u),flange=edge<.10?-.055:edge<.135?.04:0;
  const seam=Math.min(Math.abs(v-.06),Math.abs(v-.105))<.003?-.12:0;
  let rivet=0;
  if(side)for(const center of [.13,.87]){
   const dx=(u-center)*w,dy=(v*rows-Math.round(v*rows))*h/rows,r=w*.032,d=Math.hypot(dx,dy);
   if(d<r)rivet=.055-.04*(dy/r);else if(d<r+1)rivet=-.08;
  }
  const i=(y*w+x)*3;for(let c=0;c<3;c++)b[i+c]=clamp((color[c]+grain+flange+seam+rivet+rust)*255);
 }
 return sharp(b,{raw:{width:w,height:h,channels:3}}).png().toBuffer() as Promise<Buffer>;
}
export async function rail(width:number,height:number,side=false) {
 const w=Math.max(width*4,64),h=Math.max(height*4,64),b=Buffer.alloc(w*h*3);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const transverse=side?y/h:x/w,edge=Math.min(transverse,1-transverse),grain=(noise(x,y,9)-.5)*9,center=edge>.13?18:0;
  const c=side?[85,72,59]:[137+center,139+center,134+center];for(let k=0;k<3;k++)b[(y*w+x)*3+k]=clamp(c[k]+grain);
 }
 return sharp(b,{raw:{width:w,height:h,channels:3}}).png().toBuffer() as Promise<Buffer>;
}
