/** One reusable policy for small, visually prominent legacy imagery.
 * Keep operation/edge artwork and already-large images sharp; no station list.
 */
export function shouldSoftenTexture(sourcePath:string,width:number,height:number) {
    const name=sourcePath.split(/[\\/]/).at(-1)??'';
    if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0||Math.max(width,height)>512)return false;
    if(/^(psd|pids|signal|beacon|board|marker)_/i.test(name))return false;
    return /^(adv_\d+|people\d*|[a-z]{3}_(?:001|101))\.bmp$/i.test(name);
}
