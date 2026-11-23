/** Prepare a bounded DataSF city extract in the authored track's coordinate frame. */
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {authoredAlignment} from './alignment';
import {sampleImportedTrack} from '../../src/import/track';
export type XY=[number,number];
export interface CityContext {
 schemaVersion:1; sources:{file:string;sha256:string;url:string}[];
 buildings:{id:string;ring:XY[];height:number;ground:number;chainage:number;lateral:number}[];
 trees:{id:string;position:XY;species:string;chainage:number;lateral:number}[];
 streets:{id:string;name:string;points:XY[]}[];
 contours:{height:number;points:XY[]}[];
 notes:string[];
}
export function prepareCityContext(directory:string,planFile:string,output:string){
 const plan=JSON.parse(readFileSync(planFile,'utf8')),alignment=authoredAlignment(plan.waypoints,plan.blockMeters,plan.tunnel),origin=plan.waypoints[0];
 const eastScale=111320*Math.cos(origin[1]*Math.PI/180),next=plan.waypoints[1],heading=Math.atan2((next[0]-origin[0])*eastScale,(next[1]-origin[1])*111320);
 const project=(p:number[]):XY=>{const e=(p[0]-origin[0])*eastScale,n=(p[1]-origin[1])*111320;return [e*Math.cos(heading)-n*Math.sin(heading),e*Math.sin(heading)+n*Math.cos(heading)];};
 const track=Array.from({length:Math.floor(alignment.length/5)+1},(_,i)=>{const s=i*5,p=sampleImportedTrack(alignment.geometry,s);return {s,x:p.position.x,z:p.position.z,h:p.headingRadians};});
 const locate=(p:XY)=>{let best=track[0],error=Infinity;for(const t of track){const d=(p[0]-t.x)**2+(p[1]-t.z)**2;if(d<error){error=d;best=t;}}return {chainage:best.s,lateral:(p[0]-best.x)*Math.cos(best.h)-(p[1]-best.z)*Math.sin(best.h),distance:Math.sqrt(error)};};
 const nearby=(p:XY)=>{const t=locate(p);return t.distance<210&&(t.chainage<alignment.tunnel.startMeters+110||t.chainage>alignment.tunnel.endMeters-110);};
 const sources:CityContext['sources']=[],load=(name:string,id:string)=>{const file=name+'.json',bytes=readFileSync(path.join(directory,file));sources.push({file,sha256:createHash('sha256').update(bytes).digest('hex'),url:'https://data.sf.gov/resource/'+id+'.json'});return JSON.parse(bytes.toString());};
 const buildings:CityContext['buildings']=[];
 for(const b of load('buildings','ynuv-fyni'))for(const polygon of b.shape?.coordinates??[]){
  const ring=polygon[0].slice(0,-1).map(project) as XY[],center:XY=[ring.reduce((v,p)=>v+p[0],0)/ring.length,ring.reduce((v,p)=>v+p[1],0)/ring.length];
  if(!nearby(center)||ring.length<3)continue;const h=Number(b.hgt_median_m),ground=Number(b.gnd_min_m);if(!Number.isFinite(h)||!Number.isFinite(ground)||h<2)continue;
  buildings.push({id:String(b.sf16_bldgid),ring:ring.map(p=>p.map(v=>Math.round(v*100)/100) as XY),height:Math.min(38,h),ground,...locate(center)});
 }
 const treePositions=new Set<string>(),trees:CityContext['trees']=[];
 for(const t of load('trees','tkzw-k3nq')){const p=project([Number(t.longitude),Number(t.latitude)]),key=p.map(v=>Math.round(v/2)).join(',');if(!p.every(Number.isFinite)||!nearby(p)||treePositions.has(key))continue;treePositions.add(key);trees.push({id:String(t.treeid),position:p.map(v=>Math.round(v*100)/100) as XY,species:String(t.species??''),...locate(p)});}
 const streets:CityContext['streets']=[];
 for(const s of load('streets','3psu-pn9h')){const points=s.line.coordinates.map(project) as XY[];if(points.some(nearby))streets.push({id:String(s.cnn),name:s.streetname??s.street,points});}
 const contours:CityContext['contours']=[];
 for(const c of load('contours','6d73-6c4f')){const input=c.the_geom.coordinates.map(project) as XY[],points:XY[]=[];for(const p of input){if(!points.length||Math.hypot(p[0]-points.at(-1)![0],p[1]-points.at(-1)![1])>5)points.push(p.map(v=>Math.round(v*100)/100) as XY);}if(points.length)contours.push({height:Number(c.elevation)*.3048,points});}
 const result:CityContext={schemaVersion:1,sources,buildings,trees,streets,contours,notes:['DataSF SF16 footprint polygons and median building heights; detailed facades are interpretations, not surveyed front elevations.','Five-foot contours in San Francisco Elevation Datum converted to meters; used for relative scenery relief, not train alignment or a surveyed DEM.','Street-tree inventory deduplicated within 2m; park/hillside foliage supplements are authored from reference imagery.','Projection follows the initial geographic heading of the saved alignment; rounded map anchors introduce local offsets.']};
 writeFileSync(output,JSON.stringify(result)+'\n',{flag:'wx'});return {output,buildings:buildings.length,trees:trees.length,streets:streets.length,contours:contours.length};
}
/** Smoothed local contour interpolation for surrounding scenery, not railway engineering. */
export function terrainSampler(context:CityContext){
 const grid=new Map<string,{x:number;z:number;y:number}[]>(),size=40;
 for(const c of context.contours)for(const p of c.points){const key=Math.floor(p[0]/size)+','+Math.floor(p[1]/size),cell=grid.get(key)??[];cell.push({x:p[0],z:p[1],y:c.height});grid.set(key,cell);}
 return (x:number,z:number)=>{const candidates:{d:number;y:number}[]=[],gx=Math.floor(x/size),gz=Math.floor(z/size);for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)for(const p of grid.get((gx+i)+','+(gz+j))??[])candidates.push({d:(p.x-x)**2+(p.z-z)**2,y:p.y});candidates.sort((a,b)=>a.d-b.d);let sum=0,weight=0;for(const p of candidates.slice(0,12)){const w=1/Math.max(1,p.d);sum+=p.y*w;weight+=w;}if(!weight)throw Error('Terrain query outside saved contours');return sum/weight;};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){const [root,plan,out]=process.argv.slice(2);if(!root||!plan||!out)throw Error('Usage: city-context.ts <DataSF-extract-directory> <authored-plan.json> <new-context.json>');console.log(JSON.stringify(prepareCityContext(root,plan,out)));}
