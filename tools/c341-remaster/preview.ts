/** Local authoring preview: stage this owner's saved files over the current ordinary library. */
import {createServer} from 'vite';
import {existsSync,readFileSync,statSync} from 'node:fs';
import path from 'node:path';
import {buildC341Overlay,verifyC341Overlay} from './publish';
const built=buildC341Overlay();verifyC341Overlay(built);
const types:Record<string,string>={'.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.wav':'audio/wav','.gltf':'model/gltf+json','.bin':'application/octet-stream'};
const server=await createServer({configFile:path.resolve('vite.config.ts'),plugins:[{name:'saved-c341-preview-overlay',configureServer(server){server.middlewares.use((request,response,next)=>{
 const url=new URL(request.url??'/','http://localhost').pathname;
 if(url!=='/content/catalog.json'&&!url.startsWith('/content/trains/trt-c341-remastered/'))return next();
 const file=path.resolve(built.overlay,'.'+url);
 if(!file.startsWith(built.overlay+path.sep)||!existsSync(file)||!statSync(file).isFile())return next();
 response.setHeader('Content-Type',types[path.extname(file)]??'application/octet-stream');response.setHeader('Cache-Control','no-store');response.end(readFileSync(file));
});}}],server:{host:'127.0.0.1',port:4192,strictPort:true,hmr:false,watch:{ignored:['**/reference-content/**','**/public/content/**']}}});
await server.listen();console.log(JSON.stringify({pid:process.pid,overlay:built.overlay,url:'http://127.0.0.1:4192/?service='+encodeURIComponent(built.report.selectedLaunch!)}));
