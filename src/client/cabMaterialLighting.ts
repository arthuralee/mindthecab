import type{Material,PBRMaterial,Light}from'@babylonjs/core';
/** Cab-owned resources only. Preserve authored emission, alpha and controlled lamps. */
export function createCabMaterialLighting(materials:readonly Material[],lights:readonly Light[]=[],protectedMaterials:ReadonlySet<Material>=new Set()){
 const selected=[...new Set(materials)].filter(m=>m.getClassName()==='PBRMaterial').map(m=>m as PBRMaterial);
 const protectedSet=new Set(selected.filter(m=>protectedMaterials.has(m)||m.metadata?.gltf?.extras?.sourceBlendMode==='additive'));
 const snapshots=selected.filter(m=>!protectedSet.has(m)).map(material=>({material,albedo:material.albedoColor.clone(),environment:material.environmentIntensity,unlit:material.unlit}));
 const lampSnapshots=lights.map(light=>({light,intensity:light.intensity}));
 let brightness=1;
 return{update(value:number){
  brightness=value;const linear=Math.pow(value,2.2);
  for(const s of snapshots){if(s.unlit)s.material.albedoColor.copyFrom(s.albedo).scaleInPlace(linear);s.material.environmentIntensity=s.environment*linear;}
  for(const s of lampSnapshots)s.light.intensity=s.intensity*linear;
 },resources:()=>({materialExposure:brightness,dimmedMaterials:snapshots.length,protectedMaterials:protectedSet.size,cabLights:lampSnapshots.map(s=>({name:s.light.name,intensity:s.light.intensity,originalIntensity:s.intensity})),materialSamples:snapshots.filter(s=>s.unlit).slice(0,3).map(s=>({name:s.material.name,original:s.albedo.asArray(),current:s.material.albedoColor.asArray()}))})};
}
