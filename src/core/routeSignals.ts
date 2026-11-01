import {evaluateAnimatedStateRule, type AnimatedStateRule} from '../import/animated';
/** Offline-normalized source signals. No source scripting executes in the browser.
 * Sections ahead are clear in this explicitly single-player compatibility model. */
export interface RouteSignalDefinition {
  id: string;
  positionMeters: number;
  clearAspect: number;
  approachTimer?: { distanceMeters: number; secondsToClear: number };
  sourceLine?: number;
  modelIndex?: number;
  placementId?: string;
  departureStopId?: string;
  sectionOffset?: number;
  sectionIndex?: number;
  modelParts?: {rule:AnimatedStateRule;stateCount:number}[];
  /** Source pose for a native compatibility head without a packaged mesh. */
  genericPosition?: {xMeters:number;yMeters:number;yawRadians:number;pitchRadians:number;rollRadians:number};
}
export interface RouteSignalState {
  id: string;
  positionMeters: number;
  aspect: "stop" | "clear";
  visualState: number;
  partStates?: number[];
  sourceAspect: number;
  remainingSeconds: number;
}
/** Model source trackDistance as distance ahead of the train front; while the
 * signal is alongside the train the native value is zero, which also runs timers. */
export function stepRouteSignals(definitions: readonly RouteSignalDefinition[], previousTimers: Readonly<Record<string,number>>, frontPositionMeters: number, elapsedSeconds: number, timeSeconds = 0, heldSignals: ReadonlySet<string> = new Set()) {
  if (!Number.isFinite(frontPositionMeters) || !Number.isFinite(elapsedSeconds) || elapsedSeconds < 0) throw new Error('Invalid normalized route signal step');
  const timers: Record<string,number> = {};
  const signals: RouteSignalState[] = definitions.map(definition => {
    const approaches=definition.modelParts?.filter(part=>part.rule.kind==='approach').map(part=>part.rule as Extract<AnimatedStateRule,{kind:'approach'}>)??[];
    const timer=definition.approachTimer??(approaches.length?{distanceMeters:Math.max(...approaches.map(rule=>rule.distanceMeters)),secondsToClear:Math.max(...approaches.map(rule=>(rule.maximum-.5)/rule.ratePerSecond))}:undefined);
    if(!Number.isFinite(definition.positionMeters)||!Number.isFinite(definition.clearAspect)||definition.clearAspect<0||(timer&&(!Number.isFinite(timer.distanceMeters)||timer.distanceMeters<0||!Number.isFinite(timer.secondsToClear)||timer.secondsToClear<=0)))throw new Error(`Invalid normalized source signal ${definition.id}`);
    const distance=definition.positionMeters-frontPositionMeters;
    const held=heldSignals.has(definition.id)||definition.clearAspect===0;
    const elapsed=timer ? distance>timer.distanceMeters || held ? 0 : Math.min(timer.secondsToClear,(previousTimers[definition.id]??0)+elapsedSeconds) : 0;
    timers[definition.id]=elapsed;
    let remainingSeconds=timer?Math.max(0,timer.secondsToClear-elapsed):0;
    let clear=!held&&remainingSeconds<=1e-8;
    const partStates=definition.modelParts?.map((part,index)=>{
      const key=`${definition.id}:part:${index}`;
      const partElapsed=part.rule.kind==='approach'?(held||distance>part.rule.distanceMeters?0:(previousTimers[key]??0)+elapsedSeconds):0;
      timers[key]=partElapsed;
      return evaluateAnimatedStateRule(part.rule,{section:held?0:definition.clearAspect,distanceMeters:Math.max(0,distance),elapsedSeconds:partElapsed,timeSeconds});
    });
    if(approaches.length&&definition.modelParts){
      remainingSeconds=Math.max(...definition.modelParts.map((part,index)=>part.rule.kind==='approach'?Math.max(0,(part.rule.maximum-.5)/part.rule.ratePerSecond-(timers[`${definition.id}:part:${index}`]??0)):0));
      clear=!held&&remainingSeconds<=1e-8;
    }
    if(partStates?.some((value,index)=>value<0||value>=definition.modelParts![index].stateCount))throw new Error(`Signal ${definition.id} state outside declared model`);
    // Mixed-radix state key lets arbitrary multi-head source signals select saved meshes.
    let visualKey=0,multiplier=1;
    partStates?.forEach((value,index)=>{visualKey+=value*multiplier;multiplier*=definition.modelParts![index].stateCount;});
    return {id:definition.id,positionMeters:definition.positionMeters,aspect:clear?'clear':'stop',visualState:partStates?visualKey:clear?2:0,...(partStates?{partStates}:{}),sourceAspect:clear?definition.clearAspect:0,remainingSeconds} as RouteSignalState;
  });
  const next=signals.filter(signal=>signal.positionMeters>=frontPositionMeters).sort((a,b)=>a.positionMeters-b.positionMeters)[0];
  return {timers,signals,next};
}
