import {inflateRawSync} from 'node:zlib';
import type {LegacyMesh,MeshMaterial} from './b3d';

/** Static DirectX X mesh subset. Binary/MSZIP are decoded offline; unknown templates fail closed. */
export function directXTokens(input:Uint8Array,source='object.x'):string[] {
 const bytes=Buffer.from(input),header=bytes.toString('ascii',0,16);
 if(!/^xof 030[23](?:txt |bin |bzip|tzip)(?:0032|0064)$/.test(header))throw Error(`${source}: unsupported DirectX header`);
 const format=header.slice(8,12),width=Number(header.slice(12))/8;
 let data=bytes.subarray(16);
 if(format==='bzip'||format==='tzip'){
  const expected=bytes.readUInt32LE(16)-16,chunks:Buffer[]=[];let offset=20,total=0,dictionary:Buffer|undefined;
  if(expected<0||expected>64*1024*1024)throw Error(`${source}: invalid MSZIP size`);
  while(offset<bytes.length){
   const size=bytes.readUInt16LE(offset),compressed=bytes.readUInt16LE(offset+2);offset+=4;
   if(compressed<2||offset+compressed>bytes.length||bytes.toString('ascii',offset,offset+2)!=='CK')throw Error(`${source}: invalid MSZIP block`);
   const block=inflateRawSync(bytes.subarray(offset+2,offset+compressed),{dictionary,maxOutputLength:32768});
   if(block.length!==size)throw Error(`${source}: MSZIP block size mismatch`);
   chunks.push(block);total+=block.length;dictionary=Buffer.concat([dictionary??Buffer.alloc(0),block]).subarray(-32768);offset+=compressed;
  }
  if(total!==expected)throw Error(`${source}: MSZIP total size mismatch`);
  data=Buffer.concat(chunks);
 }
 if(format==='txt '||format==='tzip'){
  const text=data.toString('utf8').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,''),tokens:string[]=[];let end=0;
  for(const match of text.matchAll(/"[^"\r\n]*"|[A-Za-z_]\w*|[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|[{};,]/g)){
   if(text.slice(end,match.index).trim())throw Error(`${source}: unsupported X text syntax`);tokens.push(match[0]);end=match.index+match[0].length;
  }
  if(text.slice(end).trim())throw Error(`${source}: trailing X text syntax`);return tokens;
 }
 const tokens:string[]=[];let offset=0;
 const u32=()=>{const value=data.readUInt32LE(offset);offset+=4;return value;};
 while(offset<data.length){
  const token=data.readUInt16LE(offset);offset+=2;
  if(token===1||token===2){const length=u32();if(length>data.length-offset)throw Error(`${source}: truncated X string`);const value=data.toString('utf8',offset,offset+length).replace(/\0+$/,'');offset+=length;tokens.push(token===2?JSON.stringify(value):value);}
  else if(token===3)tokens.push(String(u32()));
  else if(token===6||token===7){const count=u32(),stride=token===6?4:width;if(count>(data.length-offset)/stride)throw Error(`${source}: truncated X numeric list`);for(let i=0;i<count;i++){tokens.push(String(token===6?data.readUInt32LE(offset):width===4?data.readFloatLE(offset):data.readDoubleLE(offset)));offset+=stride;}}
  else if(token===10)tokens.push('{');else if(token===11)tokens.push('}');
  else if(token===19||token===20)tokens.push(';');
  else throw Error(`${source}: unsupported binary X token ${token}`);
 }
 return tokens;
}
interface Block {type:string;values:string[];children:Block[]}
export function parseDirectX(input:Uint8Array,source='object.x'):LegacyMesh[] {
 const tokens=directXTokens(input,source);let cursor=0;
 const fail=(message:string):never=>{throw Error(`${source}: ${message} near token ${cursor}`);};
 const block=():Block=>{
  const type=tokens[cursor++];
  if(tokens[cursor]!=='{')cursor++; // Optional object name.
  if(tokens[cursor++]!=='{')fail('expected X block');
  const values:string[]=[],children:Block[]=[];
  while(cursor<tokens.length&&tokens[cursor]!=='}'){
   if(/^[A-Za-z_]\w*$/.test(tokens[cursor])){children.push(block());continue;}
   const value=tokens[cursor++];if(value!==';'&&value!==',')values.push(value);
  }
  if(tokens[cursor++]!=='}')fail('unclosed X block');return {type,values,children};
 };
 const roots:Block[]=[];
 while(cursor<tokens.length){if(tokens[cursor]===';'||tokens[cursor]===','){cursor++;continue;}roots.push(block());}
 const meshes:LegacyMesh[]=[];
 for(const root of roots){
  if(root.type==='Header')continue;
  if(root.type!=='Mesh')fail(`unsupported X template ${root.type}`);
  let index=0;const numbers=(count:number)=>Array.from({length:count},()=>{const value=Number(root.values[index++]);if(!Number.isFinite(value))fail('invalid X mesh number');return value;});
  const count=()=>{const value=numbers(1)[0];if(!Number.isInteger(value)||value<0||value>1000000)fail('invalid X mesh count');return value;};
  const vertices:LegacyMesh['vertices']=Array.from({length:count()},()=>({position:numbers(3) as [number,number,number],uv:[0,0] as [number,number]}));
  const faceIndices=Array.from({length:count()},()=>numbers(count()));
  if(index!==root.values.length)fail('extra X mesh fields');
  let materials:MeshMaterial[]=[{color:[1,1,1,1]}],assignments=faceIndices.map(()=>0);
  let normals:[number,number,number][]|undefined,normalIndices:number[][]|undefined;
  for(const child of root.children){
   if(child.type==='MeshMaterialList'){
    const n=Number(child.values[0]),faceCount=Number(child.values[1]);assignments=child.values.slice(2).map(Number);
    if(faceCount!==faceIndices.length||assignments.length!==faceCount||child.children.length!==n)fail('invalid X material list');
    materials=child.children.map(material=>{
     if(material.type!=='Material'||material.values.length!==11||material.values.some(v=>!Number.isFinite(Number(v))))fail('invalid X material');
     if(material.children.some(c=>c.type!=='TextureFilename')||material.children.length>1)fail('unsupported X material child');
     const texture=material.children[0]?.values[0];
     return {color:material.values.slice(0,4).map(Number) as [number,number,number,number],emissive:material.values.slice(8,11).map(Number) as [number,number,number],...(texture?{texture:texture.slice(1,-1).replace(/\\\\/g,'\\')}:{})};
    });
   }else if(child.type==='MeshTextureCoords'){
    if(Number(child.values[0])!==vertices.length||child.values.length!==1+2*vertices.length)fail('X texture coordinate count mismatch');
    for(const [i,vertex]of vertices.entries()){vertex.uv=child.values.slice(1+i*2,3+i*2).map(Number) as [number,number];if(vertex.uv.some(v=>!Number.isFinite(v)))fail('invalid X UV');}
   }else if(child.type==='MeshNormals'){
    let offset=0;const next=()=>{const value=Number(child.values[offset++]);if(!Number.isFinite(value))fail('invalid X normal');return value;};
    const size=()=>{const value=next();if(!Number.isInteger(value)||value<0||value>child.values.length)fail('invalid X normal count');return value;};
    normals=Array.from({length:size()},()=>[next(),next(),next()]);normalIndices=Array.from({length:size()},()=>Array.from({length:size()},next));
    if(offset!==child.values.length||normalIndices.length!==faceIndices.length||normalIndices.some((list,i)=>list.length!==faceIndices[i].length||list.some(n=>!Number.isInteger(n)||n<0||n>=normals!.length)))fail('invalid X normal indices');
   }else fail(`unsupported X mesh template ${child.type}`);
  }
  const faces=faceIndices.map((indices,i)=>{if(indices.length<3||indices.some(n=>!Number.isInteger(n)||n<0||n>=vertices.length)||!materials[assignments[i]])fail('invalid X face/material index');return {indices,material:materials[assignments[i]],doubleSided:false};});
  if(normals&&normalIndices){
   const expanded:LegacyMesh['vertices']=[];
   for(const [i,face]of faces.entries())face.indices=face.indices.map((original,j)=>{const index=expanded.length;expanded.push({...vertices[original],normal:normals![normalIndices![i][j]]});return index;});
   meshes.push({vertices:expanded,faces});
  }else meshes.push({vertices,faces});
 }
 if(!meshes.length)fail('no X meshes');return meshes;
}
