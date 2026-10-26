import{brightnessAtDistance,validateBrightnessEvents,type BrightnessEvent}from'../content/brightness';
/** Modest cab-only exposure, with a 35% readability floor and a short visual fade. */
export function createCabLighting(events:readonly BrightnessEvent[]=[]) {
 validateBrightnessEvents(events);let current=1,target=1,lastTime:number|undefined,lastDistance:number|undefined;
 return{update(distance:number,now=performance.now()){
  target=Math.max(.35,brightnessAtDistance(events,distance));
  if(lastTime===undefined||now<lastTime||lastDistance!==undefined&&Math.abs(distance-lastDistance)>50)current=target;
  else current+=(target-current)*(1-Math.exp(-Math.min(250,now-lastTime)/180));
  lastTime=now;lastDistance=distance;return current;
 },resources:()=>({brightness:current,targetBrightness:target,brightnessEvents:events.length})};
}
/** Shade existing opaque pixels only; transparent glass keeps its original alpha. */
export function shadeCabPhoto(ctx:CanvasRenderingContext2D,brightness:number,x:number,y:number,width:number,height:number){
 if(brightness>=.9999)return;
 ctx.save();ctx.globalCompositeOperation='source-atop';ctx.globalAlpha=1-brightness;ctx.fillStyle='#000';ctx.fillRect(x,y,width,height);ctx.restore();
}
