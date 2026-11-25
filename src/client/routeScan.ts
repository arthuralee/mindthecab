/** Inspection-only camera transport. It never changes the simulation or saved packages. */
export function routeScanBounds(
 geometry:readonly {startMeters:number;lengthMeters:number}[],
 stops:readonly {positionMeters:number}[],
 scenarioStartMeters:number,
){
 const sourceStart=Math.min(...geometry.map(block=>block.startMeters));
 const sourceEnd=Math.max(...geometry.map(block=>block.startMeters+block.lengthMeters));
 const positions=[scenarioStartMeters,...stops.map(stop=>stop.positionMeters)]
  .filter(position=>Number.isFinite(position)&&position>=sourceStart&&position<=sourceEnd);
 // Imported chainage can include a long placeholder track before the service.
 // Frame its operating extent without rebasing any scenery or simulation data.
 return positions.length?{
  startMeters:Math.max(sourceStart,Math.min(...positions)-250),
  endMeters:Math.min(sourceEnd,Math.max(...positions)+250),
 }:{startMeters:sourceStart,endMeters:sourceEnd};
}

export class RouteScan {
 positionMeters:number;
 renderedMeters:number|null=null;
 playing=false;
 direction:1|-1=1;
 metersPerSecond=100;
 ready=false;
 constructor(readonly startMeters:number,readonly endMeters:number,initialMeters=startMeters){
  if(!Number.isFinite(startMeters)||!Number.isFinite(endMeters)||endMeters<=startMeters)throw Error('Route scanner requires finite increasing bounds');
  this.positionMeters=this.clamp(initialMeters);
 }
 private clamp(value:number){return Number.isFinite(value)?Math.max(this.startMeters,Math.min(this.endMeters,value)):this.startMeters;}
 seek(value:number){if(!Number.isFinite(value))return;this.playing=false;this.positionMeters=this.clamp(value);this.ready=false;}
 toggle(){
  if(!this.playing&&((this.direction===1&&this.positionMeters===this.endMeters)||(this.direction===-1&&this.positionMeters===this.startMeters)))this.positionMeters=this.direction===1?this.startMeters:this.endMeters;
  this.playing=!this.playing;
 }
 frame(seconds:number,visible=true){
  if(!visible){this.playing=false;return;}
  if(!this.playing||!this.ready||this.renderedMeters!==this.positionMeters||!Number.isFinite(seconds)||seconds<=0)return;
  // Bound long frames and spatial steps: no hidden-tab leap or route-section skipping.
  const step=Math.min(25,Math.min(seconds,.1)*this.metersPerSecond);
  this.positionMeters=this.clamp(this.positionMeters+this.direction*step);
  this.ready=false;
  if(this.positionMeters===this.startMeters||this.positionMeters===this.endMeters)this.playing=false;
 }
 rendered(ready:boolean){this.ready=ready;if(ready)this.renderedMeters=this.positionMeters;}
 station(stops:readonly {positionMeters:number}[],direction:1|-1){
  const sorted=stops.map(s=>s.positionMeters).filter(p=>Number.isFinite(p)&&p>=this.startMeters&&p<=this.endMeters).sort((a,b)=>a-b);
  this.seek(direction===1?(sorted.find(p=>p>this.positionMeters+.5)??this.endMeters):([...sorted].reverse().find(p=>p<this.positionMeters-.5)??this.startMeters));
 }
}
export function routeScanUrl(href:string,state:{positionMeters:number;metersPerSecond:number;direction:1|-1;cabVisible:boolean;hudVisible:boolean}){
 const url=new URL(href);url.searchParams.set('inspect','route');url.searchParams.set('at',state.positionMeters.toFixed(1));url.searchParams.set('rate',String(state.metersPerSecond));url.searchParams.set('direction',String(state.direction));url.searchParams.set('cab',state.cabVisible?'1':'0');url.searchParams.set('hud',state.hudVisible?'1':'0');return url.href;
}
