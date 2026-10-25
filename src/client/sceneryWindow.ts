import type { SceneryWindowSettings } from '../content/scenery';
/** Source data remains complete; only render resources inside the moving window live. */
export interface SceneryPlacement {id:string;assetId:string;positionMeters:number;endMeters?:number}
export class SceneryWindow<A> {
 private assets=new Map<string,A>();private pending=new Map<string,Promise<void>>();private failures=new Map<string,string>();
 private active=new Map<string,SceneryPlacement>();private desired=new Map<string,SceneryPlacement>();
 private queue:{id:string;resolve:()=>void}[]=[];private running=0;private key='';private position:number|null=null;private isReady=false;
 constructor(private placements:readonly SceneryPlacement[],private operations:{load:(id:string)=>Promise<A>;place:(placement:SceneryPlacement,asset:A)=>void;remove:(id:string)=>void;unload:(asset:A)=>void},private concurrency=4,private settings?:SceneryWindowSettings){}
 update(distance:number):boolean{
  this.position=distance;
  const step=this.settings?1:100;
  const key=String(Math.floor(distance/step));
  if(key!==this.key){this.key=key;const anchor=Number(key)*step;
   this.desired=new Map(this.placements.filter(p=>(p.endMeters??p.positionMeters)>=anchor-(this.settings?.behindMeters??400)&&p.positionMeters<=anchor+(this.settings?.aheadMeters??1600)).map(p=>[p.id,p]));
   for(const [id]of this.active)if(!this.desired.has(id)){this.operations.remove(id);this.active.delete(id);}
   for(const [id,asset]of this.assets)if(![...this.desired.values()].some(p=>p.assetId===id)){this.operations.unload(asset);this.assets.delete(id);}
   for(const placement of this.desired.values())if(!this.active.has(placement.id))this.schedule(placement.assetId);
   this.materialize();
  }
  this.isReady=[...this.desired.values()].filter(p=>(p.endMeters??p.positionMeters)>=distance-(this.settings?.visibleBehindMeters??200)&&p.positionMeters<=distance+(this.settings?.visibleAheadMeters??900)).every(p=>this.active.has(p.id));return this.isReady;
 }
 private materialize(){for(const placement of this.desired.values()){const asset=this.assets.get(placement.assetId);if(asset&&!this.active.has(placement.id)){this.operations.place(placement,asset);this.active.set(placement.id,placement);}}}
 private schedule(id:string){if(this.assets.has(id)||this.pending.has(id)||this.failures.has(id))return;let resolve!:()=>void;const promise=new Promise<void>(done=>{resolve=done;});this.pending.set(id,promise);this.queue.push({id,resolve});this.pump();}
 private pump(){while(this.running<this.concurrency&&this.queue.length){const task=this.queue.shift()!;if(![...this.desired.values()].some(p=>p.assetId===task.id)){this.pending.delete(task.id);task.resolve();continue;}this.running++;
  this.operations.load(task.id).then(asset=>{if([...this.desired.values()].some(p=>p.assetId===task.id)){this.assets.set(task.id,asset);this.materialize();}else this.operations.unload(asset);}).catch(error=>this.failures.set(task.id,String(error))).finally(()=>{this.running--;this.pending.delete(task.id);task.resolve();this.pump();});
 }}
 async ready(distance:number){this.update(distance);while(this.pending.size)await Promise.all(this.pending.values());return this.update(distance);}
 retry(){this.failures.clear();this.key='';}
 status(){return {ready:this.isReady,pendingCount:this.pending.size,activePlacements:this.active.size,loadedAssets:this.assets.size};}
 resources(){return {position:this.position,ready:this.isReady,resident:[...this.active.keys()],activePlacements:this.active.size,loadedAssets:this.assets.size,pending:[...this.pending.keys()],failures:Object.fromEntries(this.failures),sourcePlacements:this.placements.length};}
}
