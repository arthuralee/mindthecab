/** Conversion references identify private intermediate artifacts, never browser endpoints. */
export const CONVERTED_PREFIX='converted:/';
export function convertedRelative(url:string):string {
 const relative=url.startsWith(CONVERTED_PREFIX)?url.slice(CONVERTED_PREFIX.length):url.startsWith('/content/bulk/')?url.slice('/content/bulk/'.length):undefined;
 if(!relative||relative.startsWith('/')||relative.split('/').some(p=>p==='..'||p==='.')||relative.includes('\\'))throw new Error(`Unsafe conversion artifact reference ${url}`);
 return relative;
}
