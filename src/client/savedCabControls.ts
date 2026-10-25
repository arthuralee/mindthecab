import type { SavedCabControl, SavedCabSubject } from '../content/remastered';
import type { CabState } from './cab';
import { cabSubjectValue } from './normalizedCab';

export function savedCabValue(subject: SavedCabSubject, state: CabState, maxBrake: number) {
  if (subject.kind === 'controller') return state.emergencyBrake ? -maxBrake - 1 : state.brakeNotch > 0 ? -state.brakeNotch : state.powerNotch;
  return cabSubjectValue(subject, state, maxBrake);
}

export function savedCabControlValue(control: SavedCabControl, state: CabState, maxBrake = 3) {
  const value = savedCabValue(control.subject, state, maxBrake);
  if (control.kind === 'visibility') return value === control.equals;
  return control.initialRadians + (control.finalRadians - control.initialRadians) * (value - control.minimum) / (control.maximum - control.minimum);
}

export function validateSavedCabControls(controls: SavedCabControl[], names: Set<string>) {
  for (const control of controls) {
    if (!names.has(control.node)) throw new Error(`Missing saved cab instrument node: ${control.node}`);
    if (control.kind === 'rotation' && (!['x', 'y', 'z'].includes(control.axis) || ![control.minimum, control.maximum, control.initialRadians, control.finalRadians].every(Number.isFinite) || control.minimum === control.maximum)) throw new Error('Invalid saved cab instrument range');
    if (control.kind === 'visibility' && !Number.isFinite(control.equals)) throw new Error('Invalid saved cab instrument state');
  }
}
