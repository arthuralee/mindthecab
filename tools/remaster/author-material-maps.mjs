// Offline mathematical material authoring, separate from packaging.
// These maps describe designed relief; they are not recovered scans or edits to
// the approved/generated color images. Ordinary builds only copy saved outputs.
import { deflateSync } from 'node:zlib';
import { mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
const args=process.argv.slice(2);
if(!args.length||args.includes('--help')){
 console.log('Usage: node tools/remaster/author-material-maps.mjs <new-output-directory> [size: 16..2048] [tile,concrete,paint,timber]');
 process.exit(args.includes('--help')?0:1);
}
const output=path.resolve(args[0]),size=Number(args[1]??1024);
if(!Number.isInteger(size)||size<16||size>2048)throw Error('Map size must be an integer from 16 to 2048');
const requested=(args[2]??'tile,concrete,paint,timber').split(',');
if(!requested.length||new Set(requested).size!==requested.length||requested.some(n=>!['tile','concrete','paint','timber'].includes(n)))throw Error('Select distinct tile,concrete,paint,timber materials');
// Require a fresh directory; saved reviewed maps must never be overwritten.
await mkdir(path.dirname(output),{recursive:true});
await mkdir(output);
const mod=(x,n)=>(x%n+n)%n,clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
function hash(x,y){let n=Math.imul(x+1987,374761393)^Math.imul(y+233,668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;}
function noise(u,v,nx,ny=nx){const x=u*nx,y=v*ny,ix=Math.floor(x),iy=Math.floor(y),a=smooth(x-ix),b=smooth(y-iy);const h=(dx,dy)=>hash(mod(ix+dx,nx),mod(iy+dy,ny));return (h(0,0)*(1-a)+h(1,0)*a)*(1-b)+(h(0,1)*(1-a)+h(1,1)*a)*b;}
const definitions={
 tile:{meters:1.2,description:'Regular 8×8 ceramic tile relief, narrow grout and mild glaze roughness; approximate alignment with generated albedo, not an inferred surface scan.',sample(u,v){const x=mod(u*8,1),y=mod(v*8,1),edge=Math.min(x,1-x,y,1-y),face=smooth((edge-.012)/.027);return {height:.0018*face+.000012*noise(u,v,192),rough:.92*(1-face)+face*(.28+.14*noise(u,v,8)),ao:.82+.18*face};}},
 concrete:{meters:2,description:'Submillimeter aggregate/pore relief and varied dry concrete roughness, independent of photographed/generated color detail.',sample(u,v){const p=noise(u,v,170),low=noise(u,v,32);return {height:.0005*low+.0008*p-.0012*Math.pow(clamp((.28-p)/.28),2),rough:.76+.2*noise(u,v,70),ao:1};}},
 paint:{meters:2,description:'Subtle rolled-paint microrelief with broad restrained roughness variation; dielectric finish.',sample(u,v){return {height:.00014*noise(u,v,250)+.0001*noise(u,v,38),rough:.36+.27*noise(u,v,24),ao:1};}},
 timber:{meters:2,description:'Authored longitudinal sleeper grain; no claim of an exact timber species or scanned sleeper.',sample(u,v){const n=noise(u,v,12,230);return {height:.002*n+.0008*noise(u,v,55),rough:.8+.18*noise(u,v,35),ao:1};}}
};
const crcTable=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
function chunk(type,data){const name=Buffer.from(type),body=Buffer.concat([name,data]);let crc=0xffffffff;for(const byte of body)crc=crcTable[(crc^byte)&255]^(crc>>>8);const result=Buffer.alloc(data.length+12);result.writeUInt32BE(data.length);name.copy(result,4);data.copy(result,8);result.writeUInt32BE((crc^0xffffffff)>>>0,result.length-4);return result;}
function png(pixels){const rows=Buffer.alloc((size*4+1)*size);for(let y=0;y<size;y++)pixels.copy(rows,y*(size*4+1)+1,y*size*4,(y+1)*size*4);const header=Buffer.alloc(13);header.writeUInt32BE(size,0);header.writeUInt32BE(size,4);header[8]=8;header[9]=6;return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(rows)),chunk('IEND',Buffer.alloc(0))]);}
const manifest={status:'candidate-awaiting-visual-review',authoring:'Analytic periodic height and roughness fields; original color images untouched',channelConvention:'Normal RGB = tangent-space XYZ, ORM RGB = occlusion/roughness/metallic, alpha=255; read as linear data',maps:[]};
for(const [name,def] of Object.entries(definitions).filter(([name])=>requested.includes(name))){
 const heights=new Float32Array(size*size),orm=Buffer.alloc(size*size*4),normal=Buffer.alloc(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=y*size+x,s=def.sample(x/size,y/size);heights[i]=s.height;orm[i*4]=Math.round(s.ao*255);orm[i*4+1]=Math.round(s.rough*255);orm[i*4+2]=0;orm[i*4+3]=255;}
 const pixelMeters=def.meters/size;
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=(y*size+x)*4;const dx=(heights[y*size+mod(x+1,size)]-heights[y*size+mod(x-1,size)])/(2*pixelMeters);const dy=(heights[mod(y+1,size)*size+x]-heights[mod(y-1,size)*size+x])/(2*pixelMeters);const length=Math.hypot(dx,dy,1);normal[i]=Math.round(127.5-127.5*dx/length);normal[i+1]=Math.round(127.5-127.5*dy/length);normal[i+2]=Math.round(127.5+127.5/length);normal[i+3]=255;}
 for(const [kind,pixels] of [['normal',normal],['orm',orm]]){const bytes=png(pixels),file=`${name}-${kind}.png`;await writeFile(path.join(output,file),bytes);manifest.maps.push({file,dimensions:[size,size],bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),metersPerRepeat:def.meters,description:def.description});}
}
await writeFile(path.join(output,'provenance.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(`Authored ${manifest.maps.length} saved data maps into ${output}`);
