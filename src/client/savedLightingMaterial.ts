import {MaterialPluginBase, ShaderLanguage, type PBRMaterial} from '@babylonjs/core';

/** Saved irradiance uses the ordinary emissive texture/UV and original-UV base colour.
 * Multiply in linear space before fog/tone mapping, leaving specular reflections intact.
 * Both lookups already belong to the PBR shader: no lights, uniforms or extra samplers.
 */
class SavedIrradiancePlugin extends MaterialPluginBase {
  constructor(material:PBRMaterial) {
    super(material, 'SavedIrradiance', 200, {}, true, true);
    this.doNotSerialize = true;
  }
  isCompatible(language:ShaderLanguage) {
    return language === ShaderLanguage.GLSL || language === ShaderLanguage.WGSL;
  }
  getCustomCode(shaderType:string) {
    return shaderType === 'fragment' ? {
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: 'finalEmissive *= albedoOpacityOut.surfaceAlbedo;',
    } : null;
  }
}

export function prepareSavedLightingMaterial(material:PBRMaterial):'diffuse'|'irradiance'|'emission'|null {
  const extras = material.metadata?.gltf?.extras;
  if (!extras) return null;
  if (extras.bakedIrradiance !== undefined && typeof extras.bakedIrradiance !== 'boolean')
    throw new Error('Invalid saved irradiance metadata');
  if (extras.bakedIrradiance === true) {
    if (extras.bakedDiffuse === true || extras.emissionOnly === true || material.unlit || !material.emissiveTexture)
      throw new Error('Saved irradiance requires a PBR emissive lighting map and no conflicting lighting mode');
    if (!material.pluginManager?.getPlugin('SavedIrradiance')) new SavedIrradiancePlugin(material);
    material.disableLighting = true;
    return 'irradiance';
  }
  if (extras.bakedDiffuse === true || extras.emissionOnly === true) {
    material.disableLighting = true;
    return extras.bakedDiffuse === true ? 'diffuse' : 'emission';
  }
  return null;
}
