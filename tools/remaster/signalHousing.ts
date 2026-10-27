import type {LegacyMesh} from '../../src/import/b3d';import {toGltf} from '../../src/import/gltf';import {box,metal} from './sourceMeshDetails';
/** Append opaque casing behind source lenses. Existing source arrays remain exact prefixes. */
export function appendSignalHousing(input:any,bufferUri:string){
 const g=structuredClone(input),parts:LegacyMesh[]=[],steel=metal([.18,.20,.19,1]),edge=metal([.30,.32,.30,1]);
 for(const y of [.1,-1]){parts.push(box(0,y,-.19,.55,.98,.32,steel));for(const x of [-.275,.275])parts.push(box(x,y,-.402,.035,.98,.035,edge));for(const yy of [y-.49,y+.49]){parts.push(box(0,yy,-.402,.55,.025,.035,edge));for(const x of [-.26,.26])parts.push(box(x,yy,-.428,.022,.022,.018,edge));}}
 const merged:LegacyMesh={vertices:[],faces:[]};for(const part of parts){const off=merged.vertices.length;merged.vertices.push(...part.vertices);merged.faces.push(...part.faces.map(f=>({...f,indices:f.indices.map(i=>i+off)})));}
 const detail=toGltf([merged],()=>undefined),d=detail.json as any;const buffers=g.buffers.length,views=g.bufferViews.length,accessors=g.accessors.length,materials=g.materials.length,meshes=g.meshes.length;
 g.buffers.push({...d.buffers[0],uri:bufferUri});g.bufferViews.push(...d.bufferViews.map((v:any)=>({...v,buffer:v.buffer+buffers})));g.accessors.push(...d.accessors.map((a:any)=>({...a,bufferView:a.bufferView+views})));
 g.materials.push(...d.materials.map((m:any)=>{delete m.extensions;m.pbrMetallicRoughness.metallicFactor=.4;m.pbrMetallicRoughness.roughnessFactor=.65;m.extras={surfaceRole:'append-only-signal-casing'};return m;}));
 g.meshes.push(...d.meshes.map((m:any)=>({...m,primitives:m.primitives.map((p:any)=>({...p,indices:p.indices+accessors,material:p.material+materials,attributes:Object.fromEntries(Object.entries(p.attributes).map(([k,v])=>[k,Number(v)+accessors]))}))})));
 const node=g.nodes.length;g.nodes.push({mesh:meshes,name:'source-bound-signal-casing'});g.scenes[g.scene??0].nodes.push(node);
 return{json:g,binary:detail.binary,triangles:d.meshes[0].primitives.reduce((n:number,p:any)=>n+d.accessors[p.indices].count/3,0)};
}
