/** Original high-resolution architectural finishes. Exact lettering stays vector-authored. */
import {sharp} from '../f-remaster/surfaces';
const svg=(body:string,w:number,h:number)=>sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`)).png().toBuffer() as Promise<Buffer>;
const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]!));
export interface StationWallStyle {han:string;latin:string;background:string;base:string;grout:string;highlight:string;largeText:string;smallText:string;largeTextSize?:number}
export function stationWall(p:StationWallStyle={han:'上環',latin:'Sheung Wan',background:'#cb8317',base:'#57564d',grout:'#775626',highlight:'#e4a943',largeText:'#682b13',smallText:'#33281a'}){
 let b=`<rect width="3072" height="1128" fill="${p.background}"/>`;
 b+=`<rect width="3072" height="188" fill="#272725"/><rect y="895" width="3072" height="233" fill="${p.base}"/>`;
 for(let x=0;x<3072;x+=256)b+=`<path d="M${x} 190V895" stroke="${p.grout}" stroke-width="5"/><path d="M${x+6} 190V895" stroke="${p.highlight}" stroke-opacity=".6" stroke-width="2"/>`;
 for(let y=0;y<1128;y+=94)b+=`<path d="M0 ${y}H3072" stroke="#65491b" stroke-opacity=".13" stroke-width="2"/>`;
 b+=`<text x="555" y="755" font-size="${p.largeTextSize??670}" font-family="PingFang TC,Heiti TC,sans-serif" fill="${p.largeText}" font-weight="600">${escape(p.han)}</text>`;
 for(const x of[265,1890,2405,2910])b+=`<g fill="${p.smallText}" text-anchor="middle"><text x="${x}" y="600" font-size="79" font-family="PingFang TC,Heiti TC,sans-serif">${escape(p.han)}</text><text x="${x}" y="665" font-size="38" font-family="Arial,sans-serif">${escape(p.latin)}</text></g>`;
 return svg(b,3072,1128);
}
/** Source-envelope tile artwork; station names and safety markings stay authored. */
export function stationTiles(color:[number,number,number],mode:'mosaic'|'label'|'floor'|'platform',label?:{han:string;latin:string}){
 const cells=mode==='mosaic'||mode==='label'?64:16,size=128/cells;let b='';
 for(let y=0;y<cells;y++)for(let x=0;x<cells;x++){const n=Math.sin(x*17.3+y*41.7)*3,c=color.map(v=>Math.max(0,Math.min(255,Math.round(v+n))));b+=`<rect x="${x*size}" y="${y*size}" width="${size}" height="${size}" fill="rgb(${c.join(',')})" stroke="#362e2e" stroke-opacity=".18" stroke-width="${mode==='mosaic'||mode==='label'?.06:.13}"/>`;}
 if(mode==='label'&&label)b+=`<g fill="#f3eee5" text-anchor="middle"><text x="64" y="61" font-family="PingFang TC,Heiti TC,sans-serif" font-size="10">${escape(label.han)}</text><text x="64" y="70" font-family="Arial,sans-serif" font-size="6">${escape(label.latin)}</text></g>`;
 if(mode==='platform'){
  b+='<rect y="35" width="128" height="16" fill="#292c29"/>';
  for(let y=37;y<50;y+=3)b+=`<path d="M0 ${y}H128" stroke="#858982" stroke-width=".6"/>`;
  for(let x=0;x<128;x+=8)b+=`<path d="M${x} 35V51" stroke="#92968e" stroke-width=".4"/>`;
  for(const x of[22,54,86,118])b+=`<path d="M${x} 52V98" stroke="#e6b519" stroke-width="1.5"/><circle cx="${x+8}" cy="92" r="4.5" fill="#e7bd2a"/><path d="M${x+8} 95V89m-2 2 2-2 2 2" fill="none" stroke="#4e4b35" stroke-width=".8"/>`;
 }
 return svg(`<g transform="scale(8)">${b}</g>`,1024,1024);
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
