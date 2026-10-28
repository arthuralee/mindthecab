/** Retile saved paving without moving a vertex or shifting the safety-line U coordinate. */
import {accessor} from '../remaster/railProfiles';
export function retileStationUv(g:any,buffers:Buffer[],p:any,treatment:{uvMode?:string;tileMeters?:number}){
 if(!treatment.uvMode)return false;
 if(!Number.isFinite(treatment.tileMeters)||treatment.tileMeters! <= 0)throw Error('Invalid paving period');
 const pos=accessor(g,buffers,p.attributes.POSITION),uv=g.accessors[p.attributes.TEXCOORD_0],view=g.bufferViews[uv.bufferView];
 if(uv.componentType!==5126||uv.type!=='VEC2')throw Error('Unsupported paving UV layout');
 if(Math.max(...pos.map(v=>v[1]))-Math.min(...pos.map(v=>v[1]))>.051)return false;
 for(let i=0;i<pos.length;i++){
  const at=(view.byteOffset??0)+(uv.byteOffset??0)+i*(view.byteStride??8);
  if(treatment.uvMode==='ground')buffers[view.buffer].writeFloatLE(pos[i][0]/treatment.tileMeters!,at);
  buffers[view.buffer].writeFloatLE(pos[i][2]/treatment.tileMeters!,at+4);
 }
 return true;
}
