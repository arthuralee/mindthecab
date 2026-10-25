// Independent authoring preview. Never publishes to the playable content catalog.
import { build } from 'esbuild';
import { mkdir, copyFile, readFile, writeFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '../..');
const candidate = path.join(root, 'reference-content/remaster/candidates/nyc-f-r46-study-v1');
const output = path.join(root, 'public/content/nyc-art-preview');
await mkdir(output, { recursive: true });
const texture = path.join(candidate, 'materials/ceramic-tile-v1.png');
await readFile(texture); // Fail explicitly; no regeneration/fallback.
await copyFile(texture, path.join(output, 'ceramic-tile-v1.png'));
await copyFile(path.join(candidate,'materials/platform-concrete-v1.png'),path.join(output,'platform-concrete-v1.png'));
await copyFile(path.join(root, 'tools/nyc-study/index.html'), path.join(output, 'index.html'));
await build({entryPoints:[path.join(root,'tools/nyc-study/preview.ts')],outfile:path.join(output,'preview.js'),bundle:true,format:'esm',target:'es2022',minify:true,logLevel:'warning'});
const files = ['index.html', 'preview.js', 'ceramic-tile-v1.png', 'platform-concrete-v1.png'];
await mkdir(path.join(output,'surface-v2'),{recursive:true});
for(const name of ['tile','concrete','paint','timber'])for(const kind of ['normal','orm']){const file=`surface-v2/${name}-${kind}.png`;await copyFile(path.join(candidate,'materials',file),path.join(output,file));files.push(file);}
const manifest = { kind:'standalone-art-preview', routeCompatibility:'not-implemented', userConceptApproval:true, runtimeApproval:false, files:[] };
for (const file of files) {const data=await readFile(path.join(output,file));manifest.files.push({file,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')});}
await writeFile(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
// Existing production preview serves dist. Add only this independent directory;
// do not rebuild, delete or overwrite any main-game bundle or catalog.
const dist = path.join(root, 'dist');
if (await stat(dist).then(s=>s.isDirectory(),()=>false)) {
 const target=path.join(dist,'content/nyc-art-preview');await mkdir(path.join(target,'surface-v2'),{recursive:true});
 for (const file of [...files,'manifest.json']) await copyFile(path.join(output,file),path.join(target,file));
}
console.log(JSON.stringify({url:'http://127.0.0.1:4173/content/nyc-art-preview/index.html',files:manifest.files},null,2));
