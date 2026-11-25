/** Append-only detail for source rail quads. The imported alignment and top faces stay intact. */
type V = [number, number, number];
const add=(a:V,b:V):V=>a.map((v,i)=>v+b[i]) as V;
const sub=(a:V,b:V):V=>a.map((v,i)=>v-b[i]) as V;
const scale=(a:V,n:number):V=>a.map(v=>v*n) as V;
const mid=(a:V,b:V)=>scale(add(a,b),.5);
const length=(a:V)=>Math.hypot(...a);
export function accessor(g:any,buffers:readonly Buffer[],index:number):number[][] {
 const a=g.accessors[index],view=g.bufferViews[a.bufferView];
 if(a.sparse)throw Error('Review sparse source accessors before detailing');
 const components=({SCALAR:1,VEC2:2,VEC3:3,VEC4:4} as Record<string,number>)[a.type];
 const size=({5121:1,5123:2,5125:4,5126:4} as Record<number,number>)[a.componentType];
 if(!components||!size)throw Error('Unsupported saved source accessor');
 const b=buffers[view.buffer],stride=view.byteStride??components*size,start=(view.byteOffset??0)+(a.byteOffset??0);
 return Array.from({length:a.count},(_,i)=>Array.from({length:components},(_,j)=>{const at=start+i*stride+j*size;return a.componentType===5126?b.readFloatLE(at):size===4?b.readUInt32LE(at):size===2?b.readUInt16LE(at):b.readUInt8(at);}));
}

/** Accepted saved rail finish: retain source faces and append a narrow metal head/web/foot. */
export function preparePbrRailProfiles(g:any,buffers:Buffer[],asset:(bytes:Buffer,extension:string)=>string){
 const detail=appendRailProfiles(g,buffers,new Set<string>((g.images??[]).map((i:any)=>i.uri)));
 if(detail.quads){
  const head=g.meshes[0].primitives.at(-3),acc=g.accessors[head.attributes.POSITION],view=g.bufferViews[acc.bufferView];
  for(let i=0;i<acc.count;i++){const at=(view.byteOffset??0)+(acc.byteOffset??0)+i*12+4;detail.binary.writeFloatLE(detail.binary.readFloatLE(at)+.003,at);}
  acc.min[1]+=.003;acc.max[1]+=.003;g.buffers.at(-1).uri=asset(detail.binary,'.bin');
  for(const m of g.materials.slice(-3)){delete m.extensions?.KHR_materials_unlit;delete m.emissiveTexture;delete m.emissiveFactor;m.pbrMetallicRoughness.roughnessFactor=m.name==='faithful rail head'?.2:.7;m.pbrMetallicRoughness.metallicFactor=m.name==='faithful rail head'?.85:.35;}
 }
 return{quads:detail.quads,triangles:detail.triangles};
}
export function appendRailProfiles(g:any,buffers:Buffer[],railImages:Set<string>) {
 const groups=[[],[],[]] as number[][][],normals=[[],[],[]] as number[][][];
 let quads=0;
 const seen=new Set<string>();
 const box=(a:V,b:V,width:number,height:number,drop:number,group:number)=>{
  const d=sub(b,a),l=Math.hypot(d[0],d[2]),axis:V=[d[0]/l,0,d[2]/l],side:V=[axis[2],0,-axis[0]];
  const c=mid(a,b);c[1]-=drop;
  const p=(x:number,y:number,z:number)=>add(c,add(scale(side,x),add([0,y,0],scale(axis,z))));
  const points=[p(-width/2,-height/2,-l/2),p(width/2,-height/2,-l/2),p(width/2,height/2,-l/2),p(-width/2,height/2,-l/2),p(-width/2,-height/2,l/2),p(width/2,-height/2,l/2),p(width/2,height/2,l/2),p(-width/2,height/2,l/2)];
  // Cross product follows glTF right-handed outward winding.
  for(const face of [[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[3,7,6,2],[0,1,5,4]]){
   const e=sub(points[face[1]],points[face[0]]),f=sub(points[face[2]],points[face[0]]);
   const n:V=[e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]],unit=scale(n,1/length(n));
   for(const i of [face[0],face[1],face[2],face[0],face[2],face[3]]){groups[group].push(points[i]);normals[group].push(unit);}
  }
 };
 for(const mesh of g.meshes??[])for(const primitive of [...mesh.primitives]){
  const material=g.materials?.[primitive.material],texture=material?.pbrMetallicRoughness?.baseColorTexture;
  const uri=texture?g.images?.[g.textures[texture.index].source]?.uri:undefined;
  if(!uri||!railImages.has(uri)||primitive.mode!==undefined&&primitive.mode!==4)continue;
  const positions=accessor(g,buffers,primitive.attributes.POSITION),indices=primitive.indices===undefined?positions.map((_:any,i:number)=>i):accessor(g,buffers,primitive.indices).flat();
  for(let i=0;i+5<indices.length;i+=6){
   const unique=new Map<string,V>();for(const index of indices.slice(i,i+6)){const p=positions[index] as V;unique.set(p.join(','),p);}
   if(unique.size!==4)continue;
   const points=[...unique.values()],key=[...unique.keys()].sort().join(';');if(seen.has(key))continue;
   if(Math.max(...points.map(p=>p[1]))-Math.min(...points.map(p=>p[1]))>.003)continue;
   const pairs=points.flatMap((a,j)=>points.slice(j+1).map(b=>({a,b,d:length(sub(a,b))}))).sort((a,b)=>a.d-b.d),edge=pairs[0];
   if(edge.d<.025||edge.d>.20)continue;
   const rest=points.filter(p=>p!==edge.a&&p!==edge.b),a=mid(edge.a,edge.b),b=mid(rest[0],rest[1]);
   if(length(sub(a,b))<.5||length(sub(a,b))>26||Math.abs(length(sub(rest[0],rest[1]))-edge.d)>.02)continue;
   seen.add(key);quads++;
   box(a,b,edge.d,.05,.026,0);box(a,b,.027,.092,.097,1);box(a,b,Math.max(edge.d,.14),.022,.154,2);
  }
 }
 if(!quads)return {quads:0,triangles:0,binary:Buffer.alloc(0)};
 const chunks:Buffer[]=[];let offset=0;
 const append=(values:number[][],type:string)=>{
  const b=Buffer.alloc(values.flat().length*4);values.flat().forEach((n,i)=>b.writeFloatLE(n,i*4));
  const bufferView=g.bufferViews.length;g.bufferViews.push({buffer:g.buffers.length,byteOffset:offset,byteLength:b.length,target:34962});offset+=b.length;chunks.push(b);
  const index=g.accessors.length;g.accessors.push({bufferView,componentType:5126,count:values.length,type,...(type==='VEC3'?{min:[0,1,2].map(i=>Math.min(...values.map(v=>v[i]))),max:[0,1,2].map(i=>Math.max(...values.map(v=>v[i])))}:{})});return index;
 };
 for(let i=0;i<groups.length;i++){
  const material=g.materials.length,color=[[.47,.48,.46],[.24,.19,.145],[.21,.22,.21]][i];
  g.materials.push({name:['faithful rail head','faithful rail web','faithful rail foot'][i],extensions:{KHR_materials_unlit:{}},pbrMetallicRoughness:{baseColorFactor:[...color.map(v=>Math.pow(v,2.2)),1],metallicFactor:0,roughnessFactor:1},doubleSided:false,alphaMode:'OPAQUE'});
  g.meshes[0].primitives.push({attributes:{POSITION:append(groups[i],'VEC3'),NORMAL:append(normals[i],'VEC3')},material,mode:4});
 }
 const binary=Buffer.concat(chunks);g.buffers.push({uri:'rail-detail.bin',byteLength:binary.length});
 return {quads,triangles:groups.reduce((sum,group)=>sum+group.length/3,0),binary};
}
