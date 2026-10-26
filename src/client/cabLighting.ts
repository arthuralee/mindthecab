import{brightnessAtDistance,validateBrightnessEvents,type BrightnessEvent}from'../content/brightness';
import type{ScenerySettings}from'../content/scenery';
/** Modest cab-only exposure, with a 35% readability floor and a short visual fade. */
export function createCabLighting(events:readonly BrightnessEvent[]=[],environment?:Pick<ScenerySettings['lighting'],'default'|'zones'>) {
 validateBrightnessEvents(events);let current=1,target=1,lastTime:number|undefined,lastDistance:number|undefined;
 const ambientReference=environment?Math.max(.0001,environment.default.ambient,...environment.zones.map(z=>z.ambient)):1;
 return{update(distance:number,now=performance.now()){
  const ambient=environment?(environment.zones.find(z=>distance>=z.startMeters&&distance<z.endMeters)??environment.default).ambient/ambientReference:1;
  target=Math.max(.35,events.length?brightnessAtDistance(events,distance):Math.min(1,ambient));
  if(lastTime===undefined||now<lastTime||lastDistance!==undefined&&Math.abs(distance-lastDistance)>50)current=target;
  else current+=(target-current)*(1-Math.exp(-Math.min(250,now-lastTime)/180));
  lastTime=now;lastDistance=distance;return current;
 },resources:()=>({brightness:current,targetBrightness:target,brightnessEvents:events.length,brightnessSource:events.length?'route-brightness':environment?'route-ambient':'default'})};
}
/** Shade existing opaque pixels only; transparent glass keeps its original alpha. */
export function shadeCabPhoto(ctx:CanvasRenderingContext2D,brightness:number,x:number,y:number,width:number,height:number){
 if(brightness>=.9999)return;
 ctx.save();ctx.globalCompositeOperation='source-atop';ctx.globalAlpha=1-brightness;ctx.fillStyle='#000';ctx.fillRect(x,y,width,height);ctx.restore();
}
