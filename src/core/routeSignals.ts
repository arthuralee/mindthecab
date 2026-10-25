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
}
export interface RouteSignalState {
  id: string;
  positionMeters: number;
  aspect: "stop" | "clear";
  visualState: 0 | 2;
  sourceAspect: number;
  remainingSeconds: number;
}
/** Model source trackDistance as distance ahead of the train front; while the
 * signal is alongside the train the native value is zero, which also runs timers. */
export function stepRouteSignals(definitions: readonly RouteSignalDefinition[], previousTimers: Readonly<Record<string,number>>, frontPositionMeters: number, elapsedSeconds: number) {
  if (!Number.isFinite(frontPositionMeters) || !Number.isFinite(elapsedSeconds) || elapsedSeconds < 0) throw new Error('Invalid normalized route signal step');
  const timers: Record<string,number> = {};
  const signals: RouteSignalState[] = definitions.map(definition => {
    const timer=definition.approachTimer;
    if(!Number.isFinite(definition.positionMeters)||!Number.isFinite(definition.clearAspect)||definition.clearAspect<=0||(timer&&(!Number.isFinite(timer.distanceMeters)||timer.distanceMeters<0||!Number.isFinite(timer.secondsToClear)||timer.secondsToClear<=0)))throw new Error(`Invalid normalized source signal ${definition.id}`);
    const distance=definition.positionMeters-frontPositionMeters;
    const elapsed=timer ? distance>timer.distanceMeters ? 0 : Math.min(timer.secondsToClear,(previousTimers[definition.id]??0)+elapsedSeconds) : 0;
    timers[definition.id]=elapsed;
    const remainingSeconds=timer?Math.max(0,timer.secondsToClear-elapsed):0;
    const clear=remainingSeconds<=1e-8;
    return {id:definition.id,positionMeters:definition.positionMeters,aspect:clear?'clear':'stop',visualState:clear?2:0,sourceAspect:clear?definition.clearAspect:0,remainingSeconds} as RouteSignalState;
  });
  const next=signals.filter(signal=>signal.positionMeters>=frontPositionMeters).sort((a,b)=>a.positionMeters-b.positionMeters)[0];
  return {timers,signals,next};
}
