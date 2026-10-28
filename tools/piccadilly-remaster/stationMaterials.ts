/** Match the supplied station's untextured cream infill to its authored ceiling palette. */
const linear=(byte:number)=>{const c=byte/255;return c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4);};
export function matchStationInfill(g:any,color:string){
 if(!/^#[a-f0-9]{6}$/i.test(color))throw Error('Invalid station paint');
 const expected=[235,235,180].map(linear),rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)),changed:any[]=[];
 for(const [index,m]of (g.materials??[]).entries()){
  const p=m.pbrMetallicRoughness,b=p?.baseColorFactor;if(!b||p.baseColorTexture||b[3]!==1||!expected.every((v,i)=>Math.abs(v-b[i])<1e-8))continue;
  const replacement=[...rgb.map(linear),1];changed.push({index,sourceFactor:[...b],outputFactor:replacement});p.baseColorFactor=replacement;
 }
 return changed;
}
