/** Explicit one-time assembly of saved ImageGen output; packaging never calls this. */
import{readFileSync,mkdirSync,writeFileSync,copyFileSync,existsSync}from'node:fs';
import{createHash}from'node:crypto';import path from'node:path';
import{decodePng}from'../../src/import/png';import{encodePng}from'../../src/import/image';
import{assemblePhotoExtension,PHOTO_EXTENSION}from'./photo-art';
const generatedFile=process.argv[2];if(!generatedFile)throw Error('Usage: author-photo.ts <saved ImageGen PNG>');
const directory=path.resolve(process.argv[3]??'reference-content/remaster/candidates/r46-photo-v4');if(existsSync(directory))throw Error('Keep existing saved art; choose a new candidate directory');
const sha=(b:Uint8Array|string)=>createHash('sha256').update(b).digest('hex'),json=(v:unknown)=>JSON.stringify(v,null,2)+'\n';
const manifest=JSON.parse(readFileSync('public/content/trains/r46/manifest.json','utf8')),variant=manifest.variants['train-r46-2014-8-car'],panel=JSON.parse(readFileSync('public'+variant.panelUrl,'utf8'));
const asset=variant.assets[panel.cab.elements.find((e:any)=>e.id==='background').image.assetId],source=readFileSync('public'+asset.url),generated=readFileSync(generatedFile);
const image=assemblePhotoExtension(decodePng(source),decodePng(generated)),bytes=encodePng(image);
mkdirSync(directory,{recursive:true});copyFileSync(generatedFile,path.join(directory,'imagegen-outpaint.png'));writeFileSync(path.join(directory,'background.png'),bytes);
const sourceIds=['train-r46-2014-4-car','train-r46-2014-8-car'];
const variants=Object.fromEntries(sourceIds.map(id=>{const v=manifest.variants[id];return[id,{trainSha256:sha(readFileSync('public'+v.trainUrl)),panelSha256:sha(readFileSync('public'+v.panelUrl))}];}));
writeFileSync(path.join(directory,'candidate.json'),json({schemaVersion:1,sourceFamily:'r46',variants,sourceBackgroundSha256:sha(source),background:{file:'background.png',sha256:sha(bytes),bytes:bytes.length,width:image.width,height:image.height},extensionPixels:PHOTO_EXTENSION}));
writeFileSync(path.join(directory,'provenance.json'),json({tool:'Built-in image_gen.imagegen; tools/r46-remaster/author-photo.ts',sourcePath:asset.sourcePath,sourceSha256:sha(source),generatedSha256:sha(generated),prompt:readFileSync(new URL('./photo-prompt.txt',import.meta.url),'utf8').trim(),assembly:'Use only generated upper quarter. Register its four window boundaries to source perspective; taper a spatially averaged per-column colour correction through the final 80 new rows; blend a 48-pixel mirrored source-edge guard to retain grain at the join; copy every original RGBA byte unchanged into the lower 720 rows.',unchanged:'Original console, handwritten 5930 plate, paper, switches and instruments; source physics and all recordings.',limitations:['Upper 240 pixels are a plausible photographic extension, not recovered original photography.','Original source image resolution is retained.','Original native ATS/rain/wiper/night/damping limitations remain.']}));
writeFileSync(path.join(directory,'approval.json'),json({sourceDirection:{status:'user-requested',evidence:'Arthur: the original one doesnt look bad at all tbh. just needs to be extended upwards (25 October 2026)'},exportedCandidate:{status:'awaiting-in-game-and-user-review'}}));
console.log(json({directory,width:image.width,height:image.height,bytes:bytes.length,sha256:sha(bytes)}));
