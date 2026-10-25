import type { RouteDefinition, TrackSample, Vector3,TrackSegment } from './contracts';
interface Prefix {distance:number;position:Vector3;heading:number;segment:TrackSegment}
export interface CompiledTrack {
 lengthMeters:number;
 sample(distanceMeters:number):TrackSample;
 gradientAt(distanceMeters:number):number;
}
const compiled=new WeakMap<RouteDefinition,CompiledTrack>();
function advance(origin:Vector3,heading:number,segment:TrackSegment,consumed:number){
 const horizontal=consumed/Math.hypot(1,segment.gradient),turn=segment.curvaturePerMeter*horizontal,half=turn/2;
 const sinc=Math.abs(half)<1e-8?1-half*half/6:Math.sin(half)/half;
 return {position:{x:origin.x+horizontal*sinc*Math.sin(heading+half),y:origin.y+horizontal*segment.gradient,z:origin.z+horizontal*sinc*Math.cos(heading+half)},heading:heading+turn};
}
/** Route definitions are immutable during a session. Compile origins once;
 * binary search preserves following-segment ownership at internal boundaries. */
export function compileTrack(route:RouteDefinition):CompiledTrack {
 const previous=compiled.get(route);if(previous)return previous;
 const prefixes:Prefix[]=[];let distance=0,position:Vector3={x:0,y:0,z:0},heading=0;
 for(const source of route.segments){const segment={...source};prefixes.push({distance,position,heading,segment});const end=advance(position,heading,segment,segment.lengthMeters);position=end.position;heading=end.heading;distance+=segment.lengthMeters;}
 const lengthMeters=distance;
 const at=(positionMeters:number)=>{
  let low=0,high=prefixes.length;
  while(low<high){const middle=(low+high)>>>1;if(prefixes[middle].distance<=positionMeters)low=middle+1;else high=middle;}
  return prefixes[Math.max(0,Math.min(prefixes.length-1,low-1))];
 };
 const result:CompiledTrack={lengthMeters,
  gradientAt(positionMeters){return at(Math.max(0,Math.min(lengthMeters,positionMeters)))?.segment.gradient??0;},
  sample(distanceMeters){
   if(!Number.isFinite(distanceMeters)||distanceMeters<0||distanceMeters>lengthMeters||!prefixes.length)throw new RangeError(`Track distance ${distanceMeters} outside [0, ${lengthMeters}]`);
   const prefix=at(distanceMeters),segment=prefix.segment,consumed=Math.min(segment.lengthMeters,Math.max(0,distanceMeters-prefix.distance));
   const end=advance(prefix.position,prefix.heading,segment,consumed),pitch=Math.atan(segment.gradient);
   return {distanceMeters,position:end.position,tangent:{x:Math.sin(end.heading)*Math.cos(pitch),y:Math.sin(pitch),z:Math.cos(end.heading)*Math.cos(pitch)},headingRadians:end.heading,pitchRadians:pitch,gradient:segment.gradient,segmentId:segment.id};
  }};
 compiled.set(route,result);return result;
}
export const routeLength=(route:RouteDefinition):number=>compileTrack(route).lengthMeters;
/** Curvature uses horizontal meters; chainage is 3D arc length. Closed domain. */
export function sampleTrack(route:RouteDefinition,distanceMeters:number):TrackSample{return compileTrack(route).sample(distanceMeters);}
