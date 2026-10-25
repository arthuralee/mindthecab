/** Fit a source panel in the viewport without cropping its authored instruments. */
export function fitCabPlane(viewportWidth:number,viewportHeight:number,width:number,height:number){
  const scale=Math.min(viewportWidth/width,viewportHeight/height);
  return {width:width*scale,height:height*scale};
}
export function applyCabLayout(canvas:HTMLCanvasElement,width:number,height:number){
  let previous='';
  return ()=>{
    const parent=canvas.parentElement!;
    const key=`${parent.clientWidth}:${parent.clientHeight}`;
    if(key===previous)return;previous=key;
    const fitted=fitCabPlane(parent.clientWidth,parent.clientHeight,width,height);
    Object.assign(canvas.style,{width:`${fitted.width}px`,height:`${fitted.height}px`,aspectRatio:`${width}/${height}`,left:'50%',transform:'translateX(-50%)',top:'auto',bottom:'0',boxShadow:'0 0 0 100vmax #15191c',clipPath:'inset(0 -100vmax)'});
  };
}
