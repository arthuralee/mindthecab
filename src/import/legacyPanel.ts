import type {ImportedPanel} from './train';
const imageProperties=['background','cover','turnon','turnoff','image'];
/** BVE2 panel images use pure blue as the native transparency key. */
export function bindLegacyPanelImages(panel:ImportedPanel,resolve:(name:string)=>string|undefined):ImportedPanel {
 const imageBindings:Record<string,string>={};
 for(const element of panel.elements)for(const key of imageProperties){const name=element.properties[key];if(!name)continue;const id=resolve(name);if(id)imageBindings[name.toLowerCase().replaceAll('\\','/')]=id;}
 return {...panel,imageBindings};
}
export function hasSourceCab(panel:ImportedPanel,assets?:Record<string,{kind:string}>):boolean {
 if(panel.animatedCab)return panel.animatedCab.parts.some(part=>part.states.some(id=>id!==null))&&panel.animatedCab.parts.every(part=>part.states.length>0&&part.states.every(id=>id===null||!assets||assets[id]?.kind==='mesh'));
 if(panel.cab){
  const cab=panel.cab;
  return Number.isFinite(cab.viewport.width)&&Number.isFinite(cab.viewport.height)&&cab.viewport.width>0&&cab.viewport.height>0&&cab.elements.some(element=>!assets||assets[element.image.assetId]?.kind==='texture')&&cab.elements.every(element=>!assets||assets[element.image.assetId]?.kind==='texture');
 }
 return !!panel.elements.find(element=>element.type==='panel'&&element.properties.background&&panel.imageBindings?.[element.properties.background.toLowerCase().replaceAll('\\','/')]&&(!assets||assets[panel.imageBindings[element.properties.background.toLowerCase().replaceAll('\\','/')]]?.kind==='texture'));
}
