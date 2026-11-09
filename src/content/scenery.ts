/** Shared scene settings authored into route packages. No route identities or presets. */
export type Rgb = [number, number, number];
export interface ReflectionEnvironment {url:string;intensity:number;rotationY?:number;range?:{startMeters:number;endMeters:number;fadeMeters:number}}
export interface SceneLighting {
  ambient: number;
  pointIntensity: number;
  pointColor: Rgb;
  lateralMeters: number;
}
export interface HeadlightSettings {
  heightMeters: number;
  lateralMeters: number;
  rangeMeters: number;
  intensity: number;
  color: Rgb;
  innerAngleRadians: number;
  outerAngleRadians: number;
  dipRadians: number;
}
export interface ScenerySettings {
  /** Authored, owner-pinned reflection radiance and optional photographic finish. */
  rendering?: {
    environment?: ReflectionEnvironment;
    /** Ordered, nonoverlapping local probes; mutually exclusive with environment. */
    environments?: ReflectionEnvironment[];
    exposure?:number; contrast?:number; toneMapping?:'aces';
    bloom?: { weight:number; threshold:number; kernel:number; scale:number };
    ambientOcclusion?: { strength:number; radius:number; samples:number; ratio:number };
  };
  clearColor: Rgb;
  farClipMeters: number;
  fog: { density: number; color: Rgb };
  textureFiltering?: { anisotropy: number; fxaa: boolean };
  lighting: {
    direction: Rgb; diffuse: Rgb; ground: Rgb;
    default: SceneLighting;
    zones: ({ id: string; name: string; startMeters: number; endMeters: number } & SceneLighting)[];
    rig: { offsetsMeters: number[]; heightMeters: number; rangeMeters: number; startMeters: number; endMeters: number };
    /** One shadowless beam mounted at the simulation's train front. */
    headlight?: HeadlightSettings;
    fixtures?: {maxActive:number; lights:{distanceMeters:number;position:Rgb;color:Rgb;intensity:number;rangeMeters:number}[]};
  };
}
export interface PlatformDoorBinding {
  placementId: string;
  leftNode: string; rightNode: string;
  slideVector: number[]; travelMeters: number; stopMeters: number;
}
export interface SceneryWindowSettings { behindMeters: number; aheadMeters: number; visibleBehindMeters: number; visibleAheadMeters: number; concurrency: number }

export function validateScenery(settings:ScenerySettings) {
  const finite=(values:number[])=>values.every(Number.isFinite);
  const color=(value:number[])=>Array.isArray(value)&&value.length===3&&finite(value)&&value.every(v=>v>=0&&v<=1);
  const lighting=settings?.lighting,rig=lighting?.rig;
  if(!lighting||!rig||!color(settings.clearColor)||!color(settings.fog?.color)||!finite([settings.farClipMeters,settings.fog.density,...lighting.direction])||settings.farClipMeters<=0||settings.fog.density<0||!color(lighting.diffuse)||!color(lighting.ground)||!Array.isArray(lighting.zones)||!Array.isArray(rig.offsetsMeters)||!finite([...rig.offsetsMeters,rig.heightMeters,rig.rangeMeters,rig.startMeters,rig.endMeters])||rig.rangeMeters<=0||rig.endMeters<rig.startMeters)throw Error('Invalid saved route environment');
  for(const values of [lighting.default,...lighting.zones])if(!values||!finite([values.ambient,values.pointIntensity,values.lateralMeters])||values.ambient<0||values.pointIntensity<0||!color(values.pointColor))throw Error('Invalid saved route lighting');
  for(const zone of lighting.zones)if(!finite([zone.startMeters,zone.endMeters])||zone.endMeters<=zone.startMeters)throw Error('Invalid saved route lighting range');
  if(settings.textureFiltering&&(!Number.isInteger(settings.textureFiltering.anisotropy)||settings.textureFiltering.anisotropy<1||settings.textureFiltering.anisotropy>16||typeof settings.textureFiltering.fxaa!=='boolean'))throw Error('Invalid saved route filtering');
  const r=settings.rendering;
  const range=(n:number,min:number,max:number)=>Number.isFinite(n)&&n>=min&&n<=max;
  const headlight = lighting.headlight;
  if (headlight !== undefined) {
    if (!headlight || !color(headlight.color) || !range(headlight.heightMeters, 0, 8) || !range(headlight.lateralMeters, -5, 5) ||
      !range(headlight.rangeMeters, .1, 200) || !range(headlight.intensity, 0, 10000) ||
      !range(headlight.outerAngleRadians, .01, Math.PI / 2) || !range(headlight.innerAngleRadians, 0, headlight.outerAngleRadians) ||
      headlight.innerAngleRadians === headlight.outerAngleRadians || !range(headlight.dipRadians, 0, Math.PI / 4)) {
      throw Error('Invalid authored train headlight');
    }
  }
  if(r){
    if(r.environments!==undefined&&(!Array.isArray(r.environments)||!r.environments.length||r.environments.length>64||r.environment!==undefined))throw Error('Invalid authored reflection sections');
    let previousEnd=-Infinity;
    for(const environment of r.environments??(r.environment?[r.environment]:[])){
      if(!environment||!/^\/content\/[^?#\\]+\.env$/.test(environment.url)||!range(environment.intensity,0,8)||!range(environment.rotationY??0,-Math.PI*2,Math.PI*2))throw Error('Invalid authored reflection environment');
      const envRange=environment.range;
      if(r.environments&&!envRange)throw Error('Local reflection requires a range');
      if(envRange&&(!finite([envRange.startMeters,envRange.endMeters,envRange.fadeMeters])||envRange.startMeters<0||envRange.endMeters<=envRange.startMeters||envRange.fadeMeters<0||envRange.fadeMeters>(envRange.endMeters-envRange.startMeters)/2||envRange.startMeters<previousEnd))throw Error('Invalid authored reflection range');
      previousEnd=envRange?.endMeters??Infinity;
    }
    if(r.exposure!==undefined&&!range(r.exposure,.05,8)||r.contrast!==undefined&&!range(r.contrast,.1,3)||r.toneMapping!==undefined&&r.toneMapping!=='aces')throw Error('Invalid authored image processing');
    if(r.bloom&&(!range(r.bloom.weight,0,1)||!range(r.bloom.threshold,0,10)||!range(r.bloom.kernel,1,128)||!range(r.bloom.scale,.1,1)))throw Error('Invalid authored bloom');
    if(r.ambientOcclusion&&(!range(r.ambientOcclusion.strength,0,3)||!range(r.ambientOcclusion.radius,.01,5)||!Number.isInteger(r.ambientOcclusion.samples)||!range(r.ambientOcclusion.samples,4,64)||!range(r.ambientOcclusion.ratio,.25,1)))throw Error('Invalid authored ambient occlusion');
  }
  const fixtures=lighting.fixtures;
  if(fixtures&&(!Number.isInteger(fixtures.maxActive)||!range(fixtures.maxActive,1,8)||!Array.isArray(fixtures.lights)||fixtures.lights.length>512||fixtures.lights.some(l=>!finite([l.distanceMeters,...l.position])||l.position.length!==3||!color(l.color)||!range(l.intensity,0,10000)||!range(l.rangeMeters,.1,200))))throw Error('Invalid authored light fixtures');
}

export function validateSceneryWindow(settings:SceneryWindowSettings) {
  if(![settings.behindMeters,settings.aheadMeters,settings.visibleBehindMeters,settings.visibleAheadMeters,settings.concurrency].every(Number.isFinite)||Math.min(settings.behindMeters,settings.aheadMeters,settings.visibleBehindMeters,settings.visibleAheadMeters)<0||settings.behindMeters<settings.visibleBehindMeters||settings.aheadMeters<settings.visibleAheadMeters||!Number.isInteger(settings.concurrency)||settings.concurrency<1||settings.concurrency>16)throw Error('Invalid saved scenery window');
}
export function validatePlatformDoors(bindings:PlatformDoorBinding[],placements:{id:string}[]) {
  const ids=new Set(placements.map(placement=>placement.id)),nodes=new Set<string>();
  for(const binding of bindings){
    if(!ids.has(binding.placementId)||typeof binding.leftNode!=='string'||typeof binding.rightNode!=='string'||binding.leftNode===binding.rightNode||!Array.isArray(binding.slideVector)||binding.slideVector.length!==3||![...binding.slideVector,binding.travelMeters,binding.stopMeters].every(Number.isFinite)||!binding.slideVector.some(value=>value!==0)||binding.travelMeters<=0)throw Error('Invalid saved platform door binding');
    for(const name of [binding.leftNode,binding.rightNode]){const key=binding.placementId+'/'+name;if(nodes.has(key))throw Error('Ambiguous saved platform door binding');nodes.add(key);}
  }
}
