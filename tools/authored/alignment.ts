/** Approximate a geographic polyline with corner fillets and uniform standard track blocks. */
import {buildTrackBlocks} from '../../src/import/track';
type P=[number,number];
const distance=(a:P,b:P)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const mix=(a:P,b:P,t:number):P=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
export function authoredAlignment(coordinates:P[],blockMeters:number,tunnel:{entrance:P;exit:P;grade:number}) {
 if(coordinates.length<3||!coordinates.flat().every(Number.isFinite)||!Number.isFinite(blockMeters)||blockMeters<=0)throw Error('Invalid authoring alignment');
 const origin=coordinates[0],eastScale=111320*Math.cos(origin[1]*Math.PI/180);
 const project=(point:P):P=>[(point[0]-origin[0])*eastScale,(point[1]-origin[1])*111320];
 const input=coordinates.map(project),smooth:P[]=[input[0]];
 for(let i=1;i<input.length-1;i++){
  const a=input[i-1],b=input[i],c=input[i+1],cut=Math.min(22,distance(a,b)*.4,distance(b,c)*.4);
  const start=mix(b,a,cut/distance(a,b)),end=mix(b,c,cut/distance(b,c));
  smooth.push(start);
  for(let j=1;j<=20;j++){const t=j/20;smooth.push(mix(mix(start,b,t),mix(b,end,t),t));}
 }
 smooth.push(input.at(-1)!);
 const cumulative=[0];for(let i=1;i<smooth.length;i++)cumulative.push(cumulative.at(-1)!+distance(smooth[i-1],smooth[i]));
 const sample=(s:number):P=>{let index=cumulative.findIndex(value=>value>=s);if(index<0)return smooth.at(-1)!;if(index===0)return smooth[0];return mix(smooth[index-1],smooth[index],(s-cumulative[index-1])/(cumulative[index]-cumulative[index-1]));};
 const length=Math.floor(cumulative.at(-1)!/blockMeters)*blockMeters;
 const chainage=(coordinate:P)=>{const target=project(coordinate);let best=0,error=Infinity;for(let s=0;s<=length;s+=.5){const e=distance(target,sample(s));if(e<error){best=s;error=e;}}return Math.round(best/blockMeters)*blockMeters;};
 const entrance=chainage(tunnel.entrance),exit=chainage(tunnel.exit);
 const heading=(s:number)=>{const a=sample(Math.max(0,s-2)),b=sample(Math.min(length,s+2));return Math.atan2(b[0]-a[0],b[1]-a[1]);};
 let previous=heading(0);const states=[];
 for(let s=0;s<length;s+=blockMeters){const next=heading(s+blockMeters),delta=Math.atan2(Math.sin(next-previous),Math.cos(next-previous));
  const gradient=s>=entrance&&s<exit?tunnel.grade:s<entrance?.008:.003;
  states.push({radiusMeters:Math.abs(delta)<1e-7?0:blockMeters/Math.hypot(1,gradient)/delta,gradient,heightMeters:0});previous=next;
 }
 return {geometry:buildTrackBlocks(states,blockMeters),states,length,chainage,tunnel:{startMeters:entrance,endMeters:exit},geographicLengthMeters:cumulative.at(-1)!};
}
