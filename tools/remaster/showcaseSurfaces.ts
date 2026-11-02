/** Original high-resolution architectural finishes. Exact lettering stays vector-authored. */
import {sharp} from '../f-remaster/surfaces';
const svg=(body:string,w:number,h:number)=>sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`)).png().toBuffer() as Promise<Buffer>;
export function stationWall(){
 let b='<rect width="3072" height="1128" fill="#cb8317"/>';
 b+='<rect width="3072" height="188" fill="#272725"/><rect y="895" width="3072" height="233" fill="#57564d"/>';
 for(let x=0;x<3072;x+=256)b+=`<path d="M${x} 190V895" stroke="#775626" stroke-width="5"/><path d="M${x+6} 190V895" stroke="#e4a943" stroke-opacity=".6" stroke-width="2"/>`;
 for(let y=0;y<1128;y+=94)b+=`<path d="M0 ${y}H3072" stroke="#65491b" stroke-opacity=".13" stroke-width="2"/>`;
 b+='<text x="555" y="755" font-size="670" font-family="PingFang TC,Heiti TC,sans-serif" fill="#682b13" font-weight="600">上環</text>';
 for(const x of[265,1890,2405,2910])b+=`<g fill="#33281a" text-anchor="middle"><text x="${x}" y="600" font-size="79" font-family="PingFang TC,Heiti TC,sans-serif">上環</text><text x="${x}" y="665" font-size="38" font-family="Arial,sans-serif">Sheung Wan</text></g>`;
 return svg(b,3072,1128);
}
export function doorAtlas(){
 let b='<rect width="1024" height="1024" fill="none"/><defs><linearGradient id="s"><stop stop-color="#555b5b"/><stop offset=".18" stop-color="#a0a7a3"/><stop offset=".25" stop-color="#d5d7c9"/><stop offset=".37" stop-color="#7d8581"/><stop offset=".8" stop-color="#9aa09b"/><stop offset="1" stop-color="#474e4e"/></linearGradient></defs>';
 b+='<path d="M0 28H1024V253H0Z" fill="#10181a"/><path d="M0 28H1024M0 247H1024" stroke="url(#s)" stroke-width="19"/>';
 for(let x=0;x<=1024;x+=128)b+=`<path d="M${x} 28V247M${x} 28L${x+128} 247" stroke="#888e88" stroke-width="8"/>`;
 for(let x=0;x<=1024;x+=256){b+=`<rect x="${Math.max(0,x-9)}" y="253" width="18" height="771" fill="url(#s)"/><rect x="${Math.max(0,x-12)}" y="253" width="3" height="771" fill="#20292a"/>`;}
 b+='<rect y="1010" width="1024" height="14" fill="url(#s)"/><rect y="251" width="1024" height="15" fill="url(#s)"/>';
 return svg(b,1024,1024);
}
export async function ceramicFloor(size=2048){
 const data=Buffer.alloc(size*size*3);let seed=17;
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const edge=Math.min(x%(size/8),size/8-1-x%(size/8),y%(size/8),size/8-1-y%(size/8));
  const tile=(Math.sin(Math.floor(x/(size/8))*7.3+Math.floor(y/(size/8))*3.7))*3;
  const v=(edge<2?80:edge<4?171:187)+tile+(seed/4294967295-.5)*6;
  const i=(y*size+x)*3;data[i]=v+5;data[i+1]=v+3;data[i+2]=v;
 }
 return sharp(data,{raw:{width:size,height:size,channels:3}}).png().toBuffer() as Promise<Buffer>;
}
