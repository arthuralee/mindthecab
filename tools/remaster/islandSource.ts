import {Matrix,Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector';
import type {ImportedPlacement} from '../../src/content/imported';

/** The importer's glTF reflects source X; preserve its world placement exactly. */
export function sourcePlacementMatrix(p:ImportedPlacement) {
    const reflect=Matrix.Scaling(-1,1,1);
    return Array.from(reflect.multiply(Matrix.Compose(Vector3.One(),Quaternion.RotationYawPitchRoll(p.yawRadians,p.pitchRadians,p.rollRadians),new Vector3(p.position.x,p.position.y,p.position.z))).multiply(reflect).asArray());
}
/** Preserve station artwork, alpha cutouts, signals and advertisements. Change surface response only. */
export function remasterSourceMaterial(material:any, textureName:string, sourceName:string) {
    const result=structuredClone(material);
    result.name=`Island / ${sourceName} / ${textureName||'structure'}`;
    const graphic=/adv_|pids_|people|signal_|beacon_|board_/i.test(textureName)||/ppl_|signal_|beacon_|pids_/i.test(sourceName);
    if(graphic) return result;
    delete result.extensions?.KHR_materials_unlit;
    const pbr=result.pbrMetallicRoughness;
    pbr.metallicFactor=/psd_|guide_|cable_|light_tube/i.test(textureName)?.25:0;
    pbr.roughnessFactor=/psd_/i.test(textureName)?.42:/_form|_[14]01|shw_00|cen_00|adm_10/i.test(textureName)?.65:.94;
    // A restrained diffuse floor keeps the original photographic identity readable in low cab lighting.
    if(pbr.baseColorTexture){result.emissiveTexture={...pbr.baseColorTexture};result.emissiveFactor=[.18,.18,.18];}
    if(/light_tube/i.test(textureName)) {result.emissiveTexture={...pbr.baseColorTexture};result.emissiveFactor=[.85,.85,.8];}
    return result;
}

/** Read the importer's tightly packed glTF arrays without assuming buffer-view offsets. */
export function readAccessor(g:any,buffers:Uint8Array[],index:number):number[] {
    const a=g.accessors[index],v=g.bufferViews[a.bufferView],size={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type as string];
    if(!size||![5126,5125].includes(a.componentType))throw Error('Expected float or unsigned integer source mesh accessor');
    const bytes=buffers[v.buffer],view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),values=[];
    for(let i=0;i<a.count;i++)for(let j=0;j<size;j++){const offset=(v.byteOffset??0)+(a.byteOffset??0)+i*(v.byteStride??size*4)+j*4;values.push(a.componentType===5126?view.getFloat32(offset,true):view.getUint32(offset,true));}
    return values;
}

/** Batch static details by material while preserving original vertices, normals and UVs. */
export function mergeSourcePrimitives(primitives:any[],read:(index:number)=>number[]) {
    const batches=new Map<number,{material:number;positions:number[];normals:number[];uvs:number[];indices:number[]}>();
    for(const p of primitives){
        let batch=batches.get(p.material);
        if(!batch){batch={material:p.material,positions:[],normals:[],uvs:[],indices:[]};batches.set(p.material,batch);}
        const offset=batch.positions.length/3;
        batch.positions.push(...read(p.attributes.POSITION));batch.normals.push(...read(p.attributes.NORMAL));batch.uvs.push(...read(p.attributes.TEXCOORD_0));
        batch.indices.push(...read(p.indices).map(i=>i+offset));
    }
    return [...batches.values()];
}

/** Split the existing textured PSD quad; retain its exact UV artwork and fixed header.
 * Travel is a presentation approximation inferred from the source texture, not surveyed hardware.
 */
export function splitSourceDoor(positions:number[],uvs:number[]) {
    const xs=positions.filter((_,i)=>i%3===0),ys=positions.filter((_,i)=>i%3===1),zs=positions.filter((_,i)=>i%3===2);
    const x=xs[0],low=Math.min(...zs),high=Math.max(...zs),bottom=Math.min(...ys),top=Math.max(...ys);
    const maxU=Math.max(...uvs.filter((_,i)=>i%2===0)),minU=Math.min(...uvs.filter((_,i)=>i%2===0));
    if(Math.max(...xs)-Math.min(...xs)>.01||maxU-minU<1)throw Error('Source PSD is not the expected repeated vertical quad');
    const atLow=zs.findIndex(z=>z===low),uAtLow=uvs[atLow*2];
    const zAt=(u:number)=>uAtLow===maxU?high-(u-minU)/(maxU-minU)*(high-low):low+(u-minU)/(maxU-minU)*(high-low);
    const parts:{positions:number[];uvs:number[];moving:'left'|'right'|null;bay:number}[]=[];
    const quad=(u0:number,u1:number,v0:number,v1:number,moving:'left'|'right'|null,bay:number)=>{
        parts.push({moving,bay,positions:[x,top-(top-bottom)*v0,zAt(u0),x,top-(top-bottom)*v1,zAt(u0),x,top-(top-bottom)*v1,zAt(u1),x,top-(top-bottom)*v0,zAt(u1)],uvs:[u0,v0,u0,v1,u1,v1,u1,v0]});
    };
    for(let u=minU;u<maxU-1e-6;u++) {
        const end=Math.min(maxU,u+1),bay=(zAt(u)+zAt(end))/2;
        quad(u,end,0,.25,null,bay);
        quad(u,u+.25,.25,1,null,bay);quad(u+.75,end,.25,1,null,bay);
        // "left" moves toward negative local Z; "right" toward positive local Z.
        quad(u+.25,u+.5,.25,1,zAt(u+.25)<zAt(u+.75)?'left':'right',bay);
        quad(u+.5,u+.75,.25,1,zAt(u+.25)<zAt(u+.75)?'right':'left',bay);
    }
    return {parts,travelMeters:(high-low)/(maxU-minU)*.235};
}
