import type{RouteCommand}from'./text';
import type{BrightnessEvent}from'../content/brightness';
/** Reused by fresh import and source-bound saved-package refresh. Keep exact chainage. */
export function sourceBrightnessEvents(commands:readonly RouteCommand[],endMeters:number):BrightnessEvent[]{
 const positions=new Map<number,BrightnessEvent>();
 for(const c of commands){if(c.name!=='brightness'||c.distanceMeters>endMeters)continue;const raw=c.args[0]?.trim(),value=raw?Number(raw):255;
  if(!Number.isFinite(c.distanceMeters)||c.distanceMeters<0||!Number.isFinite(value)||value<0||value>255)throw Error(`Source line ${c.line}: invalid brightness`);
  positions.set(c.distanceMeters,{positionMeters:c.distanceMeters,value:value/255,sourceLine:c.line});
 }
 return [...positions.values()].sort((a,b)=>a.positionMeters-b.positionMeters);
}
