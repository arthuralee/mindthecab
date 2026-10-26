import type {Material, PBRMaterial} from '@babylonjs/core';

export function savedCabMaterial(materials: readonly Material[], name: string): PBRMaterial {
 const matches = materials.filter(material => material.name === name);
 if (matches.length !== 1) throw new Error(`Missing or ambiguous saved cab material target: ${name} (${matches.length} matches)`);
 const material = matches[0];
 // Babylon objects may survive a development module refresh with a different constructor identity.
 if (material.getClassName() !== 'PBRMaterial' || !('albedoColor' in material) || !('emissiveColor' in material))
  throw new Error(`Saved cab material target is not PBR: ${name} (${material.getClassName()})`);
 return material as PBRMaterial;
}
