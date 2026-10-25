import type { NormalizedCab } from '../content/cab';

/** Bottom-align artwork; authored width-bottom panels may extend above the frame. */
export function fitCabPlane(viewportWidth:number,viewportHeight:number,width:number,height:number,fit:NormalizedCab['fit']='contain'){
  const scale=fit==='width-bottom'?viewportWidth/width:Math.min(viewportWidth/width,viewportHeight/height);
  return {width:width*scale,height:height*scale};
}
export function applyCabLayout(canvas:HTMLCanvasElement,width:number,height:number,fit:NormalizedCab['fit']='contain'){
  let previous='';
  return ()=>{
    const parent=canvas.parentElement!;
    const key=`${parent.clientWidth}:${parent.clientHeight}`;
    if(key===previous)return;previous=key;
    const fitted=fitCabPlane(parent.clientWidth,parent.clientHeight,width,height,fit);
    Object.assign(canvas.style,{width:`${fitted.width}px`,height:`${fitted.height}px`,aspectRatio:`${width}/${height}`,left:'50%',transform:'translateX(-50%)',top:'auto',bottom:'0',boxShadow:'0 0 0 100vmax #15191c',clipPath:'inset(0 -100vmax)'});
  };
}

/** Share the exact artwork fit with the world camera. A 45° vertical lens at the
 * source simulator's 4:3 reference frame defines source pixels per eye-distance.
 * The saved fit policy determines artwork scale and top, which can be negative
 * for an outpainted width-bottom panel. The world lens follows the same layout.
 */
export function sourcePanelCamera(cab: NormalizedCab, viewportWidth: number, viewportHeight: number) {
  const panel = cab.sourcePanel;
  if (!panel) return undefined;
  const fit = fitCabPlane(viewportWidth, viewportHeight, cab.viewport.width, cab.viewport.height, cab.fit);
  const scale = fit.width / cab.viewport.width;
  const left = (viewportWidth - fit.width) / 2, top = viewportHeight - fit.height;
  const sourceFocal = panel.resolution / (2 * Math.tan(Math.PI / 8) * (4 / 3));
  const focal = sourceFocal * scale;
  const centerX = left + (panel.center[0] - panel.bounds.left) * scale;
  const centerY = top + (panel.center[1] - panel.bounds.top) * scale;
  return {
    centerX, centerY, focal,
    verticalFov: 2 * Math.atan(viewportHeight / (2 * focal)),
    offsetX: 2 * centerX / viewportWidth - 1,
    offsetY: 1 - 2 * centerY / viewportHeight,
    yaw: Math.atan((panel.center[0] - panel.origin[0]) / sourceFocal),
    pitch: Math.atan((panel.origin[1] - panel.center[1]) / sourceFocal),
  };
}
