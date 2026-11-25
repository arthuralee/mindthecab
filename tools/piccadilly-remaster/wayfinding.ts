/** Saved, source-bound sign/end-wall artwork layer. No runtime changes or activation. */
import {readFileSync,writeFileSync,mkdirSync,existsSync,cpSync} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {sharp} from '../f-remaster/surfaces';
import {sha256,pinnedRead} from '../content/saved-inputs';
import {withAtlasAlpha} from '../remaster/textureAlpha';
const json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2)+'\n');
const parse=(f:string)=>JSON.parse(readFileSync(f,'utf8'));

function artwork(recipe:string,options:any={}){
 let width=1024,height=1024,body='';
 const arrow=(x:number,y:number)=>`<path d="M${x} ${y}h11m-4-4 4 4-4 4" fill="none" stroke="#f4ce32" stroke-width="1.65" stroke-linecap="square" stroke-linejoin="miter"/>`;
 if(recipe==='interchange-sign'){
  const esc=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;');
  const layout=options.layout;
  if(layout==='kings-cross'){
   width=2048;height=1024;body='<g transform="scale(8)"><rect x="4" y="15" width="248" height="54" fill="#efeee5" stroke="#303b3d" stroke-width="1"/>';
   const panels=[{x:5,w:72,color:'#101f69',lines:['Northern line']},{x:5,w:72,color:'#65acd4',lines:['Victoria line'],y:44},{x:79,w:91,color:'#cc859c',lines:['Hammersmith &amp; City','Metropolitan and','Circle lines']}];
   for(const p of panels){const y=p.y??16;body+=`<rect x="${p.x}" y="${y}" width="${p.w}" height="4" fill="${p.color}"/>`;for(const[i,line]of p.lines.entries())body+=`<text x="${p.x+3}" y="${y+14+i*8}" fill="#14264d" font-size="7.1">${line}</text>`;body+=`<path d="M${p.x+p.w-12} ${y+11}h8m-3-3 3 3-3 3" fill="none" stroke="#14264d" stroke-width="1.3"/>`;}
   body+='<path d="M78 16V68M171 16V68" stroke="#79817d" stroke-width=".6"/><rect x="176" y="20" width="72" height="20" fill="#080c0d"/><text x="180" y="34" fill="#f4ce32" font-size="11">Way out</text><path d="M235 29h9m-4-4 4 4-4 4" fill="none" stroke="#f4ce32" stroke-width="1.3"/><text x="182" y="51" fill="#17233e" font-size="7.6">King’s Cross</text><text x="182" y="62" fill="#17233e" font-size="7.6">St Pancras</text><path d="M176 44v18" stroke="#b42b36" stroke-width="3"/></g>';
  }else{
   const lines=options.lines??[],finsbury=layout==='finsbury',y=finsbury?78:60,h=finsbury?46:64;
   body=`<g transform="scale(8)"><path d="M40 1V${y}M86 1V${y}" stroke="#353a3b" stroke-width="1"/><rect x="14" y="${y}" width="100" height="${h}" fill="#efeee5" stroke="#303b3d" stroke-width=".8"/><rect x="18" y="${y+4}" width="92" height="19" fill="#080c0d"/><text x="22" y="${y+18}" fill="#f4ce32" font-size="13" font-weight="500">Way out</text>${arrow(96,y+13)}`;
   for(const[i,line]of lines.entries())body+=`<text x="20" y="${y+31+i*(finsbury?4.4:10)}" fill="#17233e" font-size="${finsbury?5.1:8.2}">${esc(line)}</text>`;
   body+='</g>';
  }
 }else if(recipe==='way-out'||recipe==='destination-sign'){
  const destination=recipe==='destination-sign',x=destination?14:17,y=destination?72:88,h=destination?43:34;
  body=`<g transform="scale(8)"><path d="M${destination?40:41} 1V${y}M${destination?86:87} 1V${y}" stroke="#353a3b" stroke-width="1"/><rect x="${x}" y="${y}" width="97" height="${h}" rx=".4" fill="#22282b"/><rect x="${x+.8}" y="${y+.8}" width="95.4" height="${h-1.6}" fill="#efeee5"/><rect x="${x+5}" y="${y+4}" width="87" height="${destination?15:26}" fill="#080c0d"/>`;
  const ty=destination?y+15:y+22,tx=x+(destination?27:options.arrowLeft?31:11),size=destination?13:options.arrowLeft?15:17;
  if(destination)body+=`<rect x="${x+5}" y="${y+4}" width="19" height="15" fill="#ae292c"/><text x="${x+14.5}" y="${y+10.3}" fill="#fff" font-size="4.5" text-anchor="middle">Exit</text><text x="${x+14.5}" y="${y+16}" fill="#fff" font-size="4.5" text-anchor="middle">point</text>`;
  body+=`<text x="${tx}" y="${ty}" fill="#f4ce32" font-size="${size}" font-weight="500" textLength="${destination?42:options.arrowLeft?54:61}" lengthAdjust="spacingAndGlyphs">Way out</text>`;
  body+=options.arrowLeft?`<path d="M${x+22} ${ty-6}h-11m4-4-4 4 4 4" fill="none" stroke="#f4ce32" stroke-width="1.65"/>`:arrow(x+77,ty-(destination?4.5:6));
  if(destination)body+=`<text x="${x+7}" y="${y+29}" fill="#17233e" font-size="7.5">Brompton Road</text><text x="${x+7}" y="${y+39}" fill="#17233e" font-size="7.5">Knightsbridge</text>`;
  body+='</g>';
 }else if(recipe==='portal'){
  // Same normalized source aperture; a quiet ceramic field replaces the coarse
  // dark stepped masonry outlines. Alpha is applied separately from the source.
  body='<rect width="1024" height="1024" fill="#bfc0b5"/>';
  for(let y=0;y<1024;y+=32)body+=`<path d="M0 ${y}H1024" stroke="#a9aaa0" stroke-width="1.6"/>`;
  for(let x=0;x<1024;x+=64)body+=`<path d="M${x} 0V1024" stroke="#a9aaa0" stroke-width="1.6"/>`;
  body+='<ellipse cx="512" cy="640" rx="403" ry="432" fill="none" stroke="#d1d1c6" stroke-width="62"/>';
  for(let a=Math.PI;a<=Math.PI*2;a+=Math.PI/15){const x=512+432*Math.cos(a),y=640+462*Math.sin(a),xx=512+373*Math.cos(a),yy=640+399*Math.sin(a);body+=`<path d="M${x} ${y}L${xx} ${yy}" stroke="#a6a79e" stroke-width="2"/>`;}
  body+='<rect width="1024" height="1024" fill="url(#wash)"/>';
 }else{
  assert(['tiles','cabinet'].includes(recipe));width=512;height=1024;
  body=`<rect width="${width}" height="${height}" fill="#c4c3b5"/>`;
  const tw=width/12,th=height/42;
  for(let row=0;row<42;row++)for(let col=-1;col<13;col++){
   const x=col*tw+(row%2)*tw/2,y=row*th,variation=((row*17+col*7)%9)/9;
   body+=`<rect x="${x+.6}" y="${y+.6}" width="${tw-1.2}" height="${th-1.2}" fill="${variation>.5?'#c8c7ba':'#c2c2b5'}" stroke="#a8aaa0" stroke-width="1.2"/><path d="M${x+2} ${y+2}h${tw-4}" stroke="#e1dfd1" stroke-width=".8"/>`;
  }
  if(recipe==='cabinet'){
   // Retain the source cabinet's UV footprint (roughly x=.625–.91,y=.31–.77).
   body+='<rect x="315" y="310" width="155" height="484" fill="#737972"/><rect x="324" y="319" width="134" height="461" fill="#565e59" stroke="#373f3c" stroke-width="3"/><rect x="333" y="330" width="116" height="6" fill="#7c827a"/><rect x="364" y="454" width="35" height="43" fill="#d7d9ce" stroke="#252e2d" stroke-width="2"/><rect x="435" y="552" width="5" height="26" rx="2" fill="#b3b8b0"/>';
   for(let y=681;y<744;y+=9)body+=`<path d="M345 ${y}h91" stroke="#303937" stroke-width="3"/>`;
  }
  body+=`<rect width="${width}" height="${height}" fill="url(#wash)"/>`;
 }
 const svg=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="Gill Sans,Arial,sans-serif"><defs><linearGradient id="wash" x2="1" y2="1"><stop stop-color="#1d2421" stop-opacity=".15"/><stop offset=".35" stop-color="#fff" stop-opacity=".025"/><stop offset="1" stop-color="#252e29" stop-opacity=".12"/></linearGradient></defs>${body}</svg>`);
 return{svg,width,height};
}

export async function authorWayfinding(base:string,planFile:string,destination:string,textureCache?:string){
 base=path.resolve(base);destination=path.resolve(destination);assert(!existsSync(destination),'Use a fresh saved candidate');
 const planBytes=readFileSync(planFile),p=JSON.parse(planBytes.toString()),record=parse(path.join(base,'candidate.json'));
 assert.equal(p.schemaVersion,1);assert.equal(record.manifestSha256,p.sourceManifestSha256,'Changed source candidate');
 const prefix=`/content/routes/${record.targetFamily}/`,pins=new Map<string,any>(record.outputs.map((v:any)=>[v.url,v]));
 const read=(url:string)=>{assert(url.startsWith(prefix),'Source escaped selected owner');const pin=pins.get(url);assert(pin,'Unpinned source');return pinnedRead(path.join(base,'public'),url.slice(1),pin);};
 assert.equal(sha256(read(prefix+'manifest.json')),p.sourceManifestSha256,'Changed source manifest');
 cpSync(path.join(base,'public'),path.join(destination,'public'),{recursive:true});const outputs=new Map(pins);
 const put=(url:string,b:Buffer)=>{assert(url.startsWith(prefix));const f=path.join(destination,'public',url);mkdirSync(path.dirname(f),{recursive:true});writeFileSync(f,b);outputs.set(url,{url,bytes:b.length,sha256:sha256(b)});return url;};
 const asset=(b:Buffer,ext:string)=>put(prefix+'assets/'+sha256(b)+ext,b);
 const cached=textureCache?parse(path.join(textureCache,'candidate.json')):undefined,cachePins=new Map<string,any>((cached?.outputs??[]).map((v:any)=>[v.url,v]));
 const manifest=JSON.parse(read(prefix+'manifest.json').toString()),serviceUrl=manifest.variants[record.coverage[0].id].serviceUrl,service=JSON.parse(read(serviceUrl).toString()),original=structuredClone(service),mappings:any[]=[];
 for(const selected of p.meshes){
  const a=service.assets[selected.assetId];assert(a?.kind==='mesh');assert.equal(a.sha256,selected.sourceSha256,'Changed selected mesh');
  const before=read(a.url);assert.equal(sha256(before),selected.sourceSha256);const g=JSON.parse(before.toString()),images:any[]=[];
  assert.equal(g.images.length,selected.textures.length,'Changed image layout');
  for(const t of selected.textures){
   assert.equal(g.images[t.index].uri,t.url,'Changed source image binding');const source=read(t.url);assert.equal(sha256(source),t.sha256,'Changed source image');if(t.recipe==='retained')continue;
   const art=artwork(t.recipe,t),prior=cached?.wayfinding.mappings.flatMap((m:any)=>m.images).find((i:any)=>i.sha256===t.sha256&&i.svgSha256===sha256(art.svg)&&!!i.mirrorX===!!t.mirrorX);let png:Buffer;
   if(prior){assert.equal(sha256(readFileSync(path.join(textureCache!,prior.svgFile))),prior.svgSha256,'Changed cached vector');const pin=cachePins.get(prior.outputUrl);assert(pin);png=pinnedRead(path.join(textureCache!,'public'),prior.outputUrl.slice(1),pin);}
   else{png=await sharp(art.svg).png().toBuffer();if(t.mirrorX)png=await sharp(png).flop().png().toBuffer();}
   if(t.recipe==='portal'&&!prior){
    const old=await sharp(source).ensureAlpha().raw().toBuffer({resolveWithObject:true}),alpha=Buffer.alloc(old.info.width*old.info.height);for(let i=0;i<alpha.length;i++)alpha[i]=old.data[i*4+3];
    const rgb=await sharp(png).removeAlpha().raw().toBuffer();png=await sharp(withAtlasAlpha(rgb,art.width,art.height,alpha,old.info.width,old.info.height),{raw:{width:art.width,height:art.height,channels:4}}).png().toBuffer();
   }
   const url=asset(png,'.png'),svgFile='vectors/'+sha256(art.svg)+'.svg';mkdirSync(path.join(destination,'vectors'),{recursive:true});writeFileSync(path.join(destination,svgFile),art.svg);g.images[t.index].uri=url;
   images.push({...t,...(prior?{cachedFrom:path.resolve(textureCache!),cachedOutputSha256:prior.outputSha256}:{}),outputUrl:url,outputSha256:sha256(png),outputBytes:png.length,width:art.width,height:art.height,svgFile,svgSha256:sha256(art.svg),alphaPolicy:t.recipe==='portal'?'Entire source aperture retained':'Authored source-fitted sign/wall envelope'});
  }
  if(selected.materialFactors){for(const[index,factor]of Object.entries(selected.materialFactors)){assert(g.materials[Number(index)],'Missing selected tint');g.materials[Number(index)].pbrMetallicRoughness.baseColorFactor=factor;}}
  else if(selected.role==='end-wall'){
   for(const i of [1,3,4])g.materials[i].pbrMetallicRoughness.baseColorFactor=[1,1,1,1];
   g.materials[2].pbrMetallicRoughness.baseColorFactor=[.50,.51,.47,1];
  }
  const bytes=json(g),url=asset(bytes,'.gltf');Object.assign(a,{url,sha256:sha256(bytes),bytes:bytes.length});
  mappings.push({assetId:selected.assetId,role:selected.role,sourceSha256:selected.sourceSha256,outputUrl:url,images,placements:service.placements.filter((v:any)=>v.assetId===selected.assetId).map((v:any)=>v.positionMeters)});
 }
 for(const key of Object.keys(original).filter(k=>k!=='assets'))assert.deepEqual(service[key],original[key],'Nonvisual layer drift');
 put(serviceUrl,json(service));
 const evidence=prefix+'wayfinding/'+sha256(planBytes).slice(0,16)+'/',proof={schemaVersion:1,status:'awaiting-user-visual-review',parentManifestSha256:p.sourceManifestSha256,planSha256:sha256(planBytes),description:p.description,reference:p.reference,mappings,toolSha256:sha256(readFileSync(new URL(import.meta.url))),sharpVersion:sharp.versions.sharp,geometry:'All buffers/accessors/UVs/indices/nodes/placements retained. No additional geometry or lights.'};
 put(evidence+'mappings.json',json(proof));put(evidence+'approval.json',json({status:'awaiting-user-visual-review',proofSha256:sha256(json(proof)),parentVisualReview:p.sourceReview??{userEvidence:'this is a great improvement',date:'2026-11-24'},newArtworkAccepted:false}));
 const notes=Buffer.concat([read(prefix+'REMASTER.md'),Buffer.from(`\n## Wayfinding and end-wall follow-up\n\n${p.description}\n\nSource-bound vector signs retain the selected arrows and destination/interchange messages. Neutral ceramic and portal images preserve the complete source tunnel alpha apertures; explicit material tints are neutralized. TfL's Underground Signs manual guides visual hierarchy; Gill Sans is an approximate local substitute for New Johnston. This is source-fitted artwork, not a surveyed reconstruction. Exact images, dimensions and shared placement coverage are in WAYFINDING.json. All previous lighting/cubes/crowds, geometry, train, operations and audio remain. New artwork awaits user visual acceptance.\n`)]);
 put(prefix+'REMASTER.md',notes);for(const v of Object.values(manifest.variants)as any[]){v.evidence['PRE-WAYFINDING-APPROVAL.json']??=v.evidence['approval.json'];v.evidence['BEFORE-WAYFINDING-'+sha256(planBytes).slice(0,8)+'.json']=v.evidence['approval.json'];if(v.evidence['WAYFINDING.json'])v.evidence['WAYFINDING-BASE-'+sha256(planBytes).slice(0,8)+'.json']=v.evidence['WAYFINDING.json'];v.evidence['WAYFINDING.json']=evidence+'mappings.json';v.evidence['approval.json']=evidence+'approval.json';}
 manifest.files=[...outputs.values()].filter(v=>v.url!==prefix+'manifest.json').sort((a,b)=>a.url.localeCompare(b.url));manifest.buildId=sha256(json({variants:manifest.variants,files:manifest.files})).slice(0,24);put(prefix+'manifest.json',json(manifest));
 const next={...record,toolVersion:'piccadilly-wayfinding-v1',parentTargetManifestSha256:p.sourceManifestSha256,wayfinding:proof,manifestSha256:sha256(json(manifest)),outputs:[...outputs.values()]};writeFileSync(path.join(destination,'candidate.json'),json(next));
 return{candidate:destination,manifestSha256:next.manifestSha256,meshes:mappings.length,images:mappings.reduce((n,m)=>n+m.images.length,0)};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const[a,b,c,cache]=process.argv.slice(2);assert(a&&b&&c,'Use <saved-base-candidate> <pinned-plan.json> <fresh-candidate> [saved-texture-cache]');console.log(JSON.stringify(await authorWayfinding(a,b,c,cache)));}
