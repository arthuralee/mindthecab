import type {ImportedPanel} from './train';
const imageProperties=['background','cover','turnon','turnoff','image'];
/** BVE2 panel images use pure blue as the native transparency key. */
export function bindLegacyPanelImages(panel:ImportedPanel,resolve:(name:string)=>string|undefined):ImportedPanel {
 const imageBindings:Record<string,string>={};
 for(const element of panel.elements)for(const key of imageProperties){const name=element.properties[key];if(!name)continue;const id=resolve(name);if(id)imageBindings[name.toLowerCase().replaceAll('\\','/')]=id;}
 return {...panel,imageBindings};
}
export function hasSourceCab(panel:ImportedPanel):boolean {
 return !!panel.cab||!!panel.elements.find(element=>element.type==='panel'&&element.properties.background&&panel.imageBindings?.[element.properties.background.toLowerCase().replaceAll('\\','/')]);
}
