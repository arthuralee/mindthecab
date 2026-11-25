/** Preserve old evidence bytes without treating their old owner URLs as runtime dependencies. */
import {sha256} from '../content/saved-inputs';
export function archiveInheritedEvidence(bytes:Buffer,targetPrefix:string){
 const document=JSON.parse(bytes.toString());
 const external=(v:any):boolean=>typeof v==='string'?v.startsWith('/content/')&&!v.startsWith(targetPrefix):Array.isArray(v)?v.some(external):v&&typeof v==='object'?Object.entries(v).some(([k,x])=>!['sources','provenance'].includes(k)&&external(x)):false;
 return external(document)?Buffer.from(JSON.stringify({schemaVersion:1,provenance:{inheritedEvidenceSha256:sha256(bytes),originalBytesBase64:bytes.toString('base64'),document}},null,2)+'\n'):bytes;
}
