/** Keep the driving view within supported aspect ratios, with one uniformly scaled plane. */
export function fitGameFrame(availableWidth:number, availableHeight:number) {
  const width=Math.max(1,availableWidth),height=Math.max(1,availableHeight);
  const aspect=Math.max(4/3,Math.min(16/9,width/height));
  const frameWidth=Math.min(width,height*aspect),frameHeight=frameWidth/aspect;
  const logicalWidth=Math.max(1024,frameWidth),scale=frameWidth/logicalWidth;
  return {width:frameWidth,height:frameHeight,left:(width-frameWidth)/2,top:(height-frameHeight)/2,logicalWidth,logicalHeight:frameHeight/scale,scale};
}

export function mountGameFrame(host:HTMLElement) {
  const previousStyle=host.getAttribute('style');
  const update=()=>{
    const frame=fitGameFrame(window.innerWidth,window.innerHeight);
    Object.assign(host.style,{position:'fixed',width:`${frame.logicalWidth}px`,height:`${frame.logicalHeight}px`,left:'50%',top:'50%',transform:`translate(-50%, -50%) scale(${frame.scale})`,transformOrigin:'center'});
    host.style.setProperty('--frame-left',`${frame.left}px`);
    host.style.setProperty('--frame-top',`${frame.top}px`);
    host.style.setProperty('--frame-width',`${frame.width}px`);
    host.style.setProperty('--frame-height',`${frame.height}px`);
    host.style.setProperty('--frame-scale',String(frame.scale));
  };
  update();
  // Run before the existing renderer's window resize listener reads the canvas parent.
  window.addEventListener('resize',update,true);
  return ()=>{window.removeEventListener('resize',update,true);if(previousStyle===null)host.removeAttribute('style');else host.setAttribute('style',previousStyle);};
}
