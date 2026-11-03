/** Offline resampling of explicitly marked, saved diffuse-radiance images. */
import assert from 'node:assert/strict';
import {sharp} from '../f-remaster/surfaces';
import {sha256} from '../content/saved-inputs';
export async function resampleSavedLightmaps(g:any,maxSize:number,read:(url:string)=>Buffer,save:(bytes:Buffer)=>string){
 assert(Number.isInteger(maxSize)&&maxSize>=16&&maxSize<=8192,'Invalid saved lightmap budget');
 const images=new Set<number>();
 for(const m of g.materials??[])if(m.extras?.bakedDiffuse===true){assert(m.emissiveTexture,'Missing saved diffuse image');images.add(g.textures[m.emissiveTexture.index].source);}
 const edits:any[]=[];
 for(const index of images){
  const image=g.images[index],sourceUrl=image.uri;assert(typeof sourceUrl==='string'&&sourceUrl.startsWith('/content/'),'Saved lightmap must be an owned file');
  const source=read(sourceUrl),meta=await sharp(source).metadata();assert(meta.width&&meta.height&&meta.format==='png','Review unsupported saved lightmap image');
  if(Math.max(meta.width,meta.height)<=maxSize)continue;
  // Keep low radiance values in floating-point linear light during filtering.
  // An 8-bit gamma intermediate crushes dark RGB channels and creates color bands.
  const bytes:Buffer=await sharp(source).pipelineColourspace('scrgb').resize(maxSize,maxSize,{fit:'inside',kernel:'lanczos3'}).toColourspace('srgb').png().toBuffer(),out=await sharp(bytes).metadata(),url=save(bytes);image.uri=url;
  edits.push({sourceUrl,sourceSha256:sha256(source),outputUrl:url,outputSha256:sha256(bytes),sourceDimensions:[meta.width,meta.height],dimensions:[out.width,out.height],sourceBytes:source.length,bytes:bytes.length,decodedRgbaBytesSaved:(meta.width*meta.height-out.width!*out.height!)*4,filter:'Lanczos3 in floating-point linear scRGB; normalized UVs and source bake retained'});
 }
 return edits;
}
