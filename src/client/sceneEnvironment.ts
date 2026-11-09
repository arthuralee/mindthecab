import {Color3, Color4, FxaaPostProcess, HemisphericLight, Light, PointLight, Scene, SpotLight, Texture, Vector3, type Camera, type BaseTexture} from '@babylonjs/core';
import type {ScenerySettings} from '../content/scenery';
import type {TrackSample} from '../core/contracts';
import {markSavedSceneryLight} from './sceneryLighting';

/** Render only the saved route settings; content authoring chooses all appearance values. */
export function createSceneEnvironment(scene:Scene,camera:Camera,settings:ScenerySettings,sample:(distance:number)=>TrackSample) {
  scene.clearColor=new Color4(...settings.clearColor,1);
  scene.fogMode=Scene.FOGMODE_EXP2;scene.fogDensity=settings.fog.density;scene.fogColor=Color3.FromArray(settings.fog.color);
  camera.maxZ=settings.farClipMeters;
  const filtering=settings.textureFiltering;
  const fxaa=filtering?.fxaa?new FxaaPostProcess('route antialiasing',1,camera):null;
  const {lighting}=settings;
  const ambient=new HemisphericLight('route ambient',Vector3.FromArray(lighting.direction),scene);
  ambient.diffuse=Color3.FromArray(lighting.diffuse);ambient.groundColor=Color3.FromArray(lighting.ground);
  const lamps=lighting.rig.offsetsMeters.map((_,i)=>{const light=new PointLight(`route light ${i}`,Vector3.Zero(),scene);light.range=lighting.rig.rangeMeters;light.falloffType=PointLight.FALLOFF_PHYSICAL;return light;});
  const beam = lighting.headlight;
  const headlight = beam ? new SpotLight('train headlight', Vector3.Zero(), Vector3.Forward(), beam.outerAngleRadians, 1, scene) : null;
  if (headlight && beam) {
    headlight.innerAngle = beam.innerAngleRadians;
    headlight.range = beam.rangeMeters;
    headlight.intensity = beam.intensity;
    headlight.diffuse = Color3.FromArray(beam.color);
    headlight.falloffType = Light.FALLOFF_GLTF;
    headlight.shadowEnabled = false;
    markSavedSceneryLight(headlight);
  }
  const fixtures=lighting.fixtures;
  const fixturePool=Array.from({length:fixtures?.maxActive??0},(_,i)=>{const light=new PointLight(`saved fixture ${i}`,Vector3.Zero(),scene);light.falloffType=PointLight.FALLOFF_PHYSICAL;light.intensity=0;markSavedSceneryLight(light);return light;});
  let zone:typeof lighting.zones[number]|undefined;
  return {
    filter(textures:BaseTexture[]) {if(filtering)for(const texture of textures){texture.anisotropicFilteringLevel=filtering.anisotropy;if(texture instanceof Texture)texture.updateSamplingMode(Texture.TRILINEAR_SAMPLINGMODE);}},
    render(distance:number) {
      zone=lighting.zones.find(zone=>distance>=zone.startMeters&&distance<zone.endMeters);
      ambient.intensity=(zone??lighting.default).ambient;
      if (headlight && beam) {
        // The simulation distance is the nose. Use its track pose independent of the cab camera.
        const pose = sample(distance);
        const sinYaw = Math.sin(pose.headingRadians), cosYaw = Math.cos(pose.headingRadians);
        const verticalOffsetAlongTrack = Math.sin(pose.pitchRadians) * beam.heightMeters;
        headlight.position.set(
          pose.position.x + cosYaw * beam.lateralMeters - sinYaw * verticalOffsetAlongTrack,
          pose.position.y + Math.cos(pose.pitchRadians) * beam.heightMeters,
          pose.position.z - sinYaw * beam.lateralMeters - cosYaw * verticalOffsetAlongTrack,
        );
        const elevation = pose.pitchRadians - beam.dipRadians;
        const horizontal = Math.cos(elevation);
        headlight.direction.set(sinYaw * horizontal, Math.sin(elevation), cosYaw * horizontal);
      }
      if(fixtures){
        const nearest=[...fixtures.lights].sort((a,b)=>Math.abs(a.distanceMeters-distance)-Math.abs(b.distanceMeters-distance)).slice(0,fixtures.maxActive);
        for(let i=0;i<fixturePool.length;i++){const light=fixturePool[i],saved=nearest[i];if(!saved){light.intensity=0;continue;}light.position.copyFromFloats(...saved.position);light.diffuse=Color3.FromArray(saved.color);light.range=saved.rangeMeters;light.intensity=saved.intensity;}
      }
      for(let i=0;i<lamps.length;i++){
        const d=Math.max(lighting.rig.startMeters,Math.min(lighting.rig.endMeters,distance+lighting.rig.offsetsMeters[i]));
        const pose=sample(d),values=lighting.zones.find(zone=>d>=zone.startMeters&&d<zone.endMeters)??lighting.default;
        const x=values.lateralMeters,height=lighting.rig.heightMeters;
        lamps[i].position.set(pose.position.x+Math.cos(pose.headingRadians)*x-Math.sin(pose.headingRadians)*Math.sin(pose.pitchRadians)*height,pose.position.y+Math.cos(pose.pitchRadians)*height,pose.position.z-Math.sin(pose.headingRadians)*x-Math.cos(pose.headingRadians)*Math.sin(pose.pitchRadians)*height);
        lamps[i].intensity=values.pointIntensity;lamps[i].diffuse=Color3.FromArray(values.pointColor);
        lamps[i].setEnabled(values.pointIntensity>0);
      }
    },
    resources: () => ({
      zone: zone?.name ?? null,
      ambient: ambient.intensity,
      lamps: lamps.map(light => ({position: light.position.asArray(), intensity: light.intensity})),
      headlight: headlight ? {position: headlight.position.asArray(), direction: headlight.direction.asArray(), intensity: headlight.intensity} : null,
      fixtures: fixturePool.map(light => ({position: light.position.asArray(), intensity: light.intensity})),
      filtering: filtering ? {...filtering, fxaaActive: !!fxaa} : null,
    }),
  };
}
