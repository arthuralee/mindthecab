/** Reviewed offline StandardMaterial -> glTF PBR calibration; runtime does no recoloring. */
export const CAB_MATERIAL_RECIPE = 'cab-pbr-calibration-v2: enamel roughness .80/specular .18; printed instruments roughness 1/specular 0; dial emissive sRGB .08/.085/.066 converted to linear; retain original base color and textures';
interface GltfMaterial { name?:string; emissiveFactor?:number[]; pbrMetallicRoughness?:{roughnessFactor?:number}; extensions?:Record<string,unknown> }
export function calibrateCabMaterials(gltf:{materials?:GltfMaterial[];extensionsUsed?:string[]}) {
 let adjusted=false;
 for(const material of gltf.materials??[]) {
  const enamel=['art cab / enamel edge','art cab / warm grey green enamel','art cab / side housing'].includes(material.name??'');
  if(material.name?.endsWith(' dial face')) material.emissiveFactor=[.08,.085,.066].map(value=>Math.pow(value,2.2));
  const printed=material.name?.endsWith(' dial face')||material.name?.endsWith(' print');
  if(!enamel&&!printed)continue;
  material.pbrMetallicRoughness??={};material.pbrMetallicRoughness.roughnessFactor=printed?1:.8;
  material.extensions={...material.extensions,KHR_materials_specular:{specularFactor:printed?0:.18}};adjusted=true;
 }
 if(adjusted)gltf.extensionsUsed=[...new Set([...(gltf.extensionsUsed??[]),'KHR_materials_specular'])];
 return gltf;
}
