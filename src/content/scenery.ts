/** Shared scene settings authored into route packages. No route identities or presets. */
export type Rgb = [number, number, number];
export interface SceneLighting {
  ambient: number;
  pointIntensity: number;
  pointColor: Rgb;
  lateralMeters: number;
}
export interface ScenerySettings {
  clearColor: Rgb;
  farClipMeters: number;
  fog: { density: number; color: Rgb };
  textureFiltering?: { anisotropy: number; fxaa: boolean };
  lighting: {
    direction: Rgb; diffuse: Rgb; ground: Rgb;
    default: SceneLighting;
    zones: ({ id: string; name: string; startMeters: number; endMeters: number } & SceneLighting)[];
    rig: { offsetsMeters: number[]; heightMeters: number; rangeMeters: number; startMeters: number; endMeters: number };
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
