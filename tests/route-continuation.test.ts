import {it,expect} from 'vitest';
import {copyPrototypeMaterial,extendTunnelScene} from '../tools/remaster/author-route-continuation';
import {accessor} from '../tools/remaster/railProfiles';
it('retains accepted material values and remaps owned prototype textures into a different glTF',()=>{
 const source={images:[{uri:'/content/routes/owner/concrete.png'}],textures:[{source:0,sampler:0}],samplers:[{wrapS:10497,wrapT:10497}]},target={images:[{uri:'/content/routes/owner/retained.png'}],textures:[{source:0}],samplers:[{}]},m={name:'reviewed wall',pbrMetallicRoughness:{baseColorTexture:{index:0,texCoord:1},baseColorFactor:[.42,.41,.38,1]},emissiveTexture:{index:0,texCoord:1},emissiveFactor:[.018,.021,.02]};
 const result=copyPrototypeMaterial(m,source,target,'saved copy');expect(result.pbrMetallicRoughness.baseColorTexture.index).toBe(1);expect(result.emissiveTexture.index).toBe(1);expect(result.emissiveFactor).toEqual(m.emissiveFactor);expect(target.images[0].uri).toContain('retained.png');expect(m.name).toBe('reviewed wall');
 expect(()=>copyPrototypeMaterial(m,{...source,images:[{uri:'https://outside.invalid/a.png'}]},target,'bad')).toThrow('Unowned prototype image');
});
it('retains source geometry and world poses while batching fixed detail below the rail',()=>{
 const values=[[-3,-.5,0],[-3,5,0],[-3,5,25]],normals=values.map(()=>[1,0,0]),bytes=Buffer.alloc(72);[...values,...normals].flat().forEach((v,i)=>bytes.writeFloatLE(v,i*4));
 const g:any={buffers:[{uri:'/source.bin',byteLength:72}],bufferViews:[{buffer:0,byteLength:36},{buffer:0,byteOffset:36,byteLength:36}],accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3'},{bufferView:1,componentType:5126,count:3,type:'VEC3'}],materials:[{name:'wall',pbrMetallicRoughness:{baseColorFactor:[.01,.01,.01,1]}},{name:'rail'}],meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1},material:0}]},{primitives:[{attributes:{POSITION:0,NORMAL:1},material:1}]}],nodes:[{translation:[40,.5,80],children:[1,2]},{name:'source wall',mesh:0},{name:'source rail',mesh:1}],scenes:[{nodes:[0]}],images:[],textures:[],samplers:[]};
 const before=structuredClone(g),materials={wall:'reviewed wall',sleeper:'reviewed sleeper',dark:'reviewed dark',steel:'reviewed steel'},prototype={materials:Object.values(materials).map(name=>({name,pbrMetallicRoughness:{roughnessFactor:.8}})),images:[],textures:[],samplers:[]},p={selectors:{wall:'^wall$',sleeper:'^sleeper$',rail:'^rail$'},prototype:{materials},track:{firstMeters:.54,pitchMeters:.65,railXs:[-.75,.75]}},saved:Buffer[]=[];
 const report=extendTunnelScene(g,[bytes],prototype,p,b=>{saved.push(b);return'/new.bin';});
 expect(report.sourceCoordinatesNormalsExact).toBe(true);expect(g.meshes.slice(0,2)).toEqual(before.meshes);expect(g.nodes[0]).toEqual(before.nodes[0]);expect(g.nodes[1].name).toBe('source wall');expect(g.meshes[g.nodes[1].mesh].primitives[0].attributes.POSITION).toBe(0);
 const firstBatch=g.meshes[g.nodes[3].mesh].primitives[0],points=accessor(g,[bytes,...saved],firstBatch.attributes.POSITION).filter(v=>v[0]>38&&v[0]<42);expect(points.length).toBeGreaterThan(0);expect(points.every(v=>v[1]<.5&&v[2]>80&&v[2]<105)).toBe(true);
 expect(()=>extendTunnelScene(structuredClone(before),[bytes],prototype,{...p,track:{...p.track,pitchMeters:0}},()=>'/bad.bin')).toThrow('Invalid saved track');
});
