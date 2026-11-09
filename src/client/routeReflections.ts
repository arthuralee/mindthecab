import type {ReflectionEnvironment} from '../content/scenery';

export function reflectionWeight(range:ReflectionEnvironment['range'],distance:number){
 if(!range)return 1;
 if(distance<range.startMeters||distance>range.endMeters)return 0;
 return range.fadeMeters===0?1:Math.min(1,(distance-range.startMeters)/range.fadeMeters,(range.endMeters-distance)/range.fadeMeters);
}
interface SavedCube {isReady():boolean;dispose():void}
const distanceTo=(e:ReflectionEnvironment,d:number)=>e.range?Math.max(e.range.startMeters-d,d-e.range.endMeters,0):0;

/** One active saved probe; retain its nearest neighbor only within the prefetch distance. */
export class RouteReflectionPool<T extends SavedCube>{
 private cubes=new Map<string,T>();
 private wanted=new Set<string>();
 constructor(private environments:readonly ReflectionEnvironment[],private create:(environment:ReflectionEnvironment)=>T,private prefetchMeters=150){}
 update(distance:number){
  const active=this.environments.find(e=>!e.range||distance>=e.range.startMeters&&distance<e.range.endMeters);
  const ranked=[...this.environments].sort((a,b)=>(a===active?-1:b===active?1:distanceTo(a,distance)-distanceTo(b,distance)));
  const environment=ranked[0];
  if(!environment){this.wanted.clear();return null;}
  const neighbor=ranked.find(e=>e.url!==environment.url&&distanceTo(e,distance)<=this.prefetchMeters);
  const wanted=neighbor?[environment,neighbor]:[environment];this.wanted=new Set(wanted.map(e=>e.url));
  for(const e of wanted)if(!this.cubes.has(e.url))this.cubes.set(e.url,this.create(e));
  const texture=this.cubes.get(environment.url)!;
  return{environment,texture,intensity:texture.isReady()?environment.intensity*reflectionWeight(environment.range,distance):0};
 }
 /** Rebind materials first so no retained material points at an evicted cube. */
 collect(){for(const[url,cube]of this.cubes)if(!this.wanted.has(url)){cube.dispose();this.cubes.delete(url);}}
 resources(){return{residentEnvironments:[...this.cubes.keys()],residentEnvironmentCount:this.cubes.size};}
 dispose(){for(const cube of this.cubes.values())cube.dispose();this.cubes.clear();this.wanted.clear();}
}
