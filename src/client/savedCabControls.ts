import type { SavedCabControl, SavedCabSubject } from '../content/delivery';
import type { CabState } from './cab';
import { cabSubjectValue } from './normalizedCab';

export function savedCabValue(subject: SavedCabSubject, state: CabState, maxBrake: number) {
  if (subject.kind === 'emergency') return Number(state.emergencyBrake);
  if (subject.kind === 'controller') return state.emergencyBrake ? -maxBrake - 1 : state.brakeNotch > 0 ? -state.brakeNotch : state.powerNotch;
  return cabSubjectValue(subject as import('../content/cab').CabSubject, state, maxBrake);
}
export function savedCabControlValue(control: SavedCabControl, state: CabState, maxBrake = 3):number|boolean {
  if(control.kind==='viewport-position')throw new Error('Viewport control needs camera dimensions');
  let value = savedCabValue(control.subject, state, maxBrake);
  if (control.kind === 'visibility') return value === control.equals;
  if (control.kind === 'material') return value !== 0;
  if(control.clamp)value=Math.max(control.minimum,Math.min(control.maximum,value));
  if(control.stops){
    const right=control.stops.findIndex(stop=>stop.value>=value);
    const b=control.stops[right<0?control.stops.length-1:right],a=control.stops[Math.max(0,right<0?control.stops.length-1:right-1)];
    return a===b?a.radians:a.radians+(b.radians-a.radians)*(value-a.value)/(b.value-a.value);
  }
  return control.initialRadians + (control.finalRadians - control.initialRadians) * (value - control.minimum) / (control.maximum - control.minimum);
}
export function validateSavedCabControls(controls: SavedCabControl[], names: Set<string>) {
  for (const control of controls) {
    if (typeof control.node!=='string' || !names.has(control.node)) throw new Error(`Missing saved cab instrument node: ${control.node}`);
    if(control.kind!=='viewport-position'){const subject=control.subject;if(!subject||!['speed','power','brake','reverser','pressure','doors','controller','emergency'].includes(subject.kind))throw new Error('Invalid saved cab subject');if(subject.kind==='speed'&&!['mph','km/h'].includes(subject.unit)||subject.kind==='pressure'&&!['brake-cylinder','main-reservoir','straight-air-pipe','brake-pipe'].includes(subject.circuit)||subject.kind==='doors'&&!['closed','left-open','right-open'].includes(subject.state))throw new Error('Invalid saved cab subject');}
    if (control.kind === 'rotation' && (!['x', 'y', 'z'].includes(control.axis) || ![control.minimum, control.maximum, control.initialRadians, control.finalRadians].every(Number.isFinite) || control.minimum === control.maximum || control.stops?.some((stop,i,all)=>!Number.isFinite(stop.value)||!Number.isFinite(stop.radians)||(i>0&&stop.value<=all[i-1].value)) || control.stops?.length===0)) throw new Error('Invalid saved cab instrument range');
    if (control.kind === 'visibility' && !Number.isFinite(control.equals)) throw new Error('Invalid saved cab instrument state');
    if (control.kind === 'material' && (![...control.active,...control.inactive,control.emissiveScale].every(Number.isFinite)||control.active.length!==3||control.inactive.length!==3))throw new Error('Invalid saved cab material control');
    if (control.kind === 'viewport-position' && (![-1,1].includes(control.side)||![control.depthMeters,control.insetMeters].every(Number.isFinite)||control.depthMeters<=0))throw new Error('Invalid saved cab viewport control');
  }
}
