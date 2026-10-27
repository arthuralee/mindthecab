/** Native malformed-art recovery, scoped to saved source files; no runtime parser changes. */
export function recoverZeroScale(text:string) {
 const changes:{line:number;before:string;after:string}[]=[];
 const result=text.split(/\r?\n/).map((line,index)=>{
  const m=/^(\s*scale(?:all)?\s*,?\s*)([^;]*)(.*)$/i.exec(line);if(!m)return line;
  const args=m[2].split(',');let changed=false;
  for(let i=0;i<Math.min(3,args.length);i++)if(args[i].trim()!==''&&Number(args[i])===0){args[i]='1';changed=true;}
  if(!changed)return line;const after=m[1]+args.join(',')+m[3];changes.push({line:index+1,before:line,after});return after;
 }).join('\n');return {text:result,changes};
}
/** Source mean values encode the old baked lighting; never brighten night materials to day levels. */
export function sourceToneGain(source:number[],replacement:number[]) {
 const linear=(v:number)=>v/255<=.04045?v/255/12.92:((v/255+.055)/1.055)**2.4;
 const gain=source.slice(0,3).map((v,i)=>linear(v)/Math.max(1e-9,linear(replacement[i])));
 return gain.some(v=>v>1.02)?undefined:gain.map(v=>Math.min(1,v));
}
export function applySourceTone(g:any,imageGains:Map<number,number[]>) {
 const changes:{material:number;gain:number[];before:number[];after:number[]}[]=[];
 for(const [i,m] of (g.materials??[]).entries()){
  const p=m.pbrMetallicRoughness,index=p?.baseColorTexture?.index;if(index===undefined)continue;
  const gain=imageGains.get(g.textures[index].source);if(!gain)continue;
  const before=[...p.baseColorFactor??[1,1,1,1]],after=before.map((v:number,c:number)=>c<3?v*gain[c]:v);p.baseColorFactor=after;changes.push({material:i,gain,before,after});
 }return changes;
}
