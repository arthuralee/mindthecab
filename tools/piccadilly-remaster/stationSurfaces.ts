/** New vector-authored station artwork in source UV space; exact signs stay code-native. */
import {sharp} from '../f-remaster/surfaces';
const esc=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
export interface StationTreatment {recipe:string;station:string;style?:string;trim?:string;base?:string;side?:string;portal?:number[];uvMode?:string;tileMeters?:number;whiteEnd?:number;yellowStart?:number;yellowEnd?:number;skirting?:string;finish?:'photographic';surfaceDetail?:boolean;resolutionScale?:1|2}
const noise=(x:number,y:number)=>{let n=Math.imul(x+167,374761393)^Math.imul(y+521,668265263);n=Math.imul(n^(n>>>13),1274126177);return((n^(n>>>16))>>>0)/4294967295;};
function tileField(x:number,y:number,w:number,h:number,color:string,brick=false,cellWidth?:number,cellHeight?:number){
 let svg=`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}"/>`;
 const tw=cellWidth??(brick?20:21),th=cellHeight??(brick?8:10);
 for(let row=0;row<Math.ceil(h/th);row++)for(let col=-1;col<Math.ceil(w/tw);col++){
  const px=x+col*tw+(brick&&row%2?tw/2:0),py=y+row*th,v=noise(col+50,row+60);
  svg+=`<rect x="${px+.4}" y="${py+.4}" width="${tw-.8}" height="${th-.8}" rx=".5" fill="${color}" stroke="#777467" stroke-opacity=".36" stroke-width=".6"/><rect x="${px+1}" y="${py+1}" width="${tw-2}" height="${th-2}" fill="${v>.5?'#fff':'#000'}" opacity="${Math.abs(v-.5)*.065}"/><path d="M${px+1},${py+th-1}h${tw-2}" stroke="#fff" stroke-opacity=".3" stroke-width=".7"/>`;
 }
 return svg;
}
function roundel(name:string,cx:number,cy:number,scale=1){return `<g transform="translate(${cx} ${cy}) scale(${scale})"><circle r="36" fill="none" stroke="#c83034" stroke-width="11"/><rect x="-57" y="-10" width="114" height="20" fill="#16285d"/><text x="0" y="5.3" fill="white" font-family="Arial,sans-serif" font-size="14" font-weight="600" text-anchor="middle" textLength="${Math.min(106,name.length*8)}" lengthAdjust="spacingAndGlyphs">${esc(name.toUpperCase())}</text></g>`;}
function poster(x:number,y:number,kind:number){
 const w=102,h=138;
 let art='';if(kind%3===0){art=`<rect width="98" height="134" fill="#e1ddcb"/><path d="M5 92Q50 40 93 110M8 122Q49 65 90 102" fill="none" stroke="#345b4c" stroke-width="2"/>`;for(let i=0;i<10;i++){const a=10+i*8,b=54+Math.sin(i*1.4)*24;art+=`<ellipse cx="${a}" cy="${b}" rx="6" ry="17" transform="rotate(${i*33} ${a} ${b})" fill="${i%2?'#567761':'#8a9d73'}"/>`;}art+=`<text x="49" y="20" text-anchor="middle" font-family="Georgia,serif" font-size="12" fill="#254b3c">OPEN AIR</text><text x="49" y="32" text-anchor="middle" font-family="Arial" font-size="5" letter-spacing="1.2">TAKE THE LONG WAY HOME</text>`;}
 else if(kind%3===1){art=`<rect width="98" height="134" fill="#152f4a"/><circle cx="70" cy="50" r="32" fill="#e4a15d"/><path d="M0 110Q35 70 98 84V134H0" fill="#4e8f91"/><path d="M0 126Q45 87 98 106V134H0" fill="#8fbaac"/><text x="10" y="21" font-family="Arial" font-size="10" fill="#fff">SEE MORE.</text><text x="10" y="34" font-family="Arial" font-size="10" fill="#fff">WALK LONDON.</text>`;}
 else {art=`<rect width="98" height="134" fill="#b54a3e"/><circle cx="50" cy="64" r="32" fill="#e9cf90"/><circle cx="50" cy="64" r="19" fill="#b54a3e"/><path d="M14 44L84 85M14 85L84 44" stroke="#243447" stroke-width="7"/><text x="49" y="20" font-family="Georgia" font-size="12" fill="#fff" text-anchor="middle">AFTER HOURS</text><text x="49" y="121" font-family="Arial" font-size="6" fill="#fff" text-anchor="middle" letter-spacing="1">ART · MUSIC · LONDON</text>`;}
 return `<g transform="translate(${x} ${y})"><rect x="-2" y="-2" width="${w+4}" height="${h+4}" fill="#282c2a"/><rect width="${w}" height="${h}" fill="#b5b6ae"/><g transform="translate(2 2)">${art}</g></g>`;
}
export function stationArtwork(t:StationTreatment){
 let width=2048,height=512,body='';
 if(t.recipe==='roundel'){width=256;height=256;body=`<rect width="256" height="256" fill="#e9e8df"/>${roundel(t.station,128,128,1.7)}`;}
 else if(t.recipe==='nameboard'){width=1024;height=128;body=`<rect width="1024" height="128" fill="#f0efe6"/><path d="M0 3H1024M0 125H1024" stroke="#727a82" stroke-width="2"/>${roundel('',63,64,.85)}<text x="147" y="87" font-family="Arial,sans-serif" font-size="62" font-weight="600" fill="#182b5a" textLength="820" lengthAdjust="spacingAndGlyphs">${esc(t.station.toUpperCase())}</text>`;}
 else if(t.recipe.startsWith('platform-')&&!['platform-wall'].includes(t.recipe)){
  width=t.recipe==='platform-edge'?128:512;height=512;
  if(t.recipe==='platform-floor')body=tileField(0,0,512,512,'#999b96',false,256,256);
  else if(t.recipe==='platform-side')body=tileField(0,0,512,512,'#4b4d49',true);
  else body=`<rect width="128" height="512" fill="#858984"/><rect width="${128*(t.whiteEnd??.31)}" height="512" fill="#dadbd2"/><rect x="${128*(t.yellowStart??.44)}" width="${128*((t.yellowEnd??.49)-(t.yellowStart??.44))}" height="512" fill="#d8b52b"/><path d="M0 128H128M0 256H128M0 384H128" stroke="#666d66" stroke-width="1.2"/>`;
 }else{
  const platform=t.recipe==='platform-wall',top=260,base=t.base??'#d7d5c5',trim=t.trim??'#8b763e';
  body=`<rect width="2048" height="512" fill="${base}"/><path d="M0 0H2048V260H0Z" fill="url(#ceiling)"/>`;
  // Quiet lining panels follow the arch; no perspective or illumination is baked into the UV atlas.
  for(let x=0;x<2048;x+=100)body+=`<path d="M${x} 0V${top}" stroke="#77766c" stroke-opacity=".17" stroke-width="1"/><path d="M${x+1} 0V${top}" stroke="#fff" stroke-opacity=".3" stroke-width="1"/>`;
  const scheme=t.style??'classic';
  if(['green-park','south-ken','leicester'].includes(scheme)){
   for(const x of platform?[218,286]:[1600,1668])body+=`<rect x="${x}" width="14" height="260" fill="${trim}"/><rect x="${x+19}" width="4" height="260" fill="${trim}"/>`;
  }else for(const x of [500,650,1500,1650])body+=`<rect x="${x}" width="14" height="260" fill="${trim}" opacity=".8"/>`;
  const wall=!platform&&!['ochre','cobalt'].includes(scheme)?base:scheme==='ochre'?'#98753b':scheme==='cobalt'?'#233c73':scheme==='teal'?'#a6ada1':scheme==='classic'?'#d2c4a4':'#d6d8ce';
  body+=tileField(0,top,2048,252,wall,scheme==='ochre');
  if(platform&&(scheme==='green-park'||scheme==='circus')){
   const colors=scheme==='green-park'?['#559ab3','#a95466','#60885b']:['#489675','#4e8baf','#a34b54'];
   for(let y=338;y<500;y+=10)for(let x=0;x<2048;x+=21){const v=(y-338)/162+Math.sin(x/130)*.065,index=Math.min(2,Math.max(0,Math.floor(v*3)));body+=`<rect x="${x+.5}" y="${y+.5}" width="20" height="9" rx=".5" fill="${colors[index]}" stroke="#d8d5b9" stroke-width=".6"/>`;}
  }
  if(scheme==='classic'||scheme==='teal'){
   body+=`<rect y="292" width="2048" height="9" fill="${trim}"/><rect y="466" width="2048" height="8" fill="${trim}"/>`;
   for(let x=40;x<2048;x+=80)body+=`<path d="M${x} 315l20 11 20-11-20-11Z" fill="${trim}" opacity=".75"/>`;
  }
  if(scheme==='covent'&&platform)body+=`<rect x="700" y="286" width="600" height="45" fill="#e0ddd0" stroke="#7c6b3f" stroke-width="3"/><text x="1000" y="316" font-family="Arial" font-size="30" fill="#805334" text-anchor="middle" letter-spacing="4">COVENT GARDEN</text>`;
  if(scheme==='gloucester'&&platform)for(let x=0;x<2048;x+=84)body+=`<path d="M${x} 370h22l10-12 10 12h22v14h-22l-10 12-10-12h-22z" fill="#28402d"/>`;
  if(!platform&&t.skirting)body+=`<rect y="418" width="2048" height="65" fill="${t.skirting}"/>`;
  body+=`<rect y="254" width="2048" height="7" fill="#55594f"/><rect y="261" width="2048" height="5" fill="#e2e2d8"/>`;
  if(platform){
   body+=roundel(t.station,700,392)+roundel(t.station,1710,392)+poster(1004,337,1)+poster(1400,337,2);
   // Source aperture is supplied explicitly in original 256×256 atlas coordinates.
   if(t.portal){const [x,y,w,h]=t.portal;body+=`<rect x="${x*8}" y="${y*2}" width="${w*8}" height="${h*2}" fill="#171b18"/><path d="M${x*8} ${y*2}v${h*2}" stroke="#b5b8af" stroke-width="3"/>`;}
  }else body+=poster(300,326,0)+poster(900,326,1)+poster(1510,326,2);
  body+=`<rect y="500" width="2048" height="12" fill="#353a33"/>`;
 }
 if(t.finish==='photographic'){
  // Source-fitted panel finishes: large quiet surfaces, rather than a tiny tiled
  // texture repeated across the vault. Lighting belongs to the separate bake.
  if(['wall','platform-wall'].includes(t.recipe)){
   const platform=t.recipe==='platform-wall',base=t.base??'#ecece6',trim=t.trim??'#566687';
   body=`<rect width="2048" height="512" fill="${base}"/>`;
   for(let x=0;x<2048;x+=256)body+=`<path d="M${x} 0V512" stroke="#7e8582" stroke-opacity=".26" stroke-width="1.1"/><path d="M${x+1.5} 0V512" stroke="#fff" stroke-opacity=".5" stroke-width="1"/>`;
   body+=`<path d="M0 260H2048" stroke="#a1a7a2" stroke-width="1.2"/>`;
   if(t.surfaceDetail)body+=tileField(0,261,2048,251,base,false,48,16);
   if(platform){
    body+=`<rect y="278" width="2048" height="5" fill="${trim}"/><rect y="459" width="2048" height="13" fill="${trim}" opacity=".8"/>`;
    // Retain distinctive authored station motifs in their wall band, never on
    // the otherwise plain ceiling. These are colour/layout cues, not a survey.
    if(['classic','teal'].includes(t.style??''))for(let x=40;x<2048;x+=160)body+=`<path d="M${x} 307l15 8 15-8-15-8Z" fill="${trim}" opacity=".7"/>`;
    if(t.style==='gloucester')for(let x=0;x<2048;x+=168)body+=`<path d="M${x} 305h22l10-10 10 10h22v10h-22l-10 10-10-10h-22z" fill="${trim}"/>`;
    if(t.style==='covent')body+='<text x="1000" y="318" font-family="Arial" font-size="25" fill="#805334" text-anchor="middle" letter-spacing="4">COVENT GARDEN</text>';
    body+=roundel(t.station,700,392)+roundel(t.station,1710,392)+poster(1004,337,1)+poster(1400,337,2);
    if(t.portal){const[x,y,w,h]=t.portal;body+=`<rect x="${x*8}" y="${y*2}" width="${w*8}" height="${h*2}" fill="#161a1c"/>`;}
   }else{
    body+=poster(300,326,0)+poster(900,326,1)+poster(1510,326,2);
    body+=`<rect y="474" width="2048" height="38" fill="${t.skirting??'#313638'}"/>`;
   }
   body+='<rect y="505" width="2048" height="7" fill="#303537"/>';
  }else if(t.recipe==='platform-floor'){
   body='<rect width="512" height="512" fill="#c1c2b9"/>';
   for(let y=0;y<512;y+=256)for(let x=0;x<512;x+=256)body+=`<path d="M${x} ${y}h256v256" fill="none" stroke="#a8ada6" stroke-width=".65"/>`;
   for(let i=0;i<1800;i++){const x=noise(i,1)*512,y=noise(i,2)*512;body+=`<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width=".7" height=".7" fill="#747b74" opacity=".14"/>`;}
  }else if(t.recipe==='platform-edge'){
   body='<rect width="128" height="512" fill="#b7bab3"/>';
   for(let x=0;x<128;x+=2.5)body+=`<path d="M${x} 0V512" stroke="#717872" stroke-opacity=".5" stroke-width=".65"/>`;
   body+=`<rect width="${128*(t.whiteEnd??.31)}" height="512" fill="#e3e5dc"/><rect x="${128*(t.yellowStart??.44)}" width="${128*((t.yellowEnd??.49)-(t.yellowStart??.44))}" height="512" fill="#edcc39"/>`;
  }else if(['roundel','nameboard'].includes(t.recipe))body=body.replaceAll('#e9e8df','#f0f0e9').replaceAll('#f0efe6','#f0f0e9');
 }
 const scale=t.resolutionScale??1;if(![1,2].includes(scale))throw Error('Invalid artwork resolution scale');
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${width*scale}" height="${height*scale}" viewBox="0 0 ${width} ${height}"><defs><linearGradient id="ceiling" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#21251f" stop-opacity=".13"/></linearGradient></defs>${body}</svg>`;
 return {width:width*scale,height:height*scale,svg};
}
export async function stationSurface(t:StationTreatment){
 const art=stationArtwork(t);let bytes:Buffer=await sharp(Buffer.from(art.svg)).png().toBuffer();
 if(t.surfaceDetail&&['wall','platform-wall','platform-floor'].includes(t.recipe)){
  const raw=await sharp(bytes).ensureAlpha().raw().toBuffer({resolveWithObject:true}),w=raw.info.width,h=raw.info.height,b=raw.data;
  // Neutral material variation only. Saturated signs/posters and dark lettering
  // keep their authored pixels. Deterministic colour detail is not bake noise.
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const i=(y*w+x)*4,rgb=[b[i],b[i+1],b[i+2]];
   if(Math.min(...rgb)<145||Math.max(...rgb)-Math.min(...rgb)>24)continue;
   const fine=(noise(x,y)-.5)*(t.recipe==='platform-floor'?8:2.2),broad=(noise(Math.floor(x/32),Math.floor(y/32))-.5)*(t.recipe==='platform-floor'?3:1.8);
   const fleck=t.recipe==='platform-floor'&&noise(x+700,y+300)>.985?-10:0;
   for(let c=0;c<3;c++)b[i+c]=Math.max(0,Math.min(255,Math.round(b[i+c]+fine+broad+fleck)));
  }
  bytes=await sharp(b,{raw:{width:w,height:h,channels:4}}).png().toBuffer();
 }
 return {...art,bytes};
}
