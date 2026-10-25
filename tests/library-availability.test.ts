import {describe,it,expect} from 'vitest';
import {availabilitySummary} from '../src/client/libraryAvailability';
describe('player-facing compatibility summaries',()=>{
 it('summarizes timetable and missing scenery without displaying parser diagnostics',()=>{
  const summary=availabilitySummary('Saved timetable is not finite. 24 scenery placements have unresolved asset bindings. Required command @fog has no importer implementation');
  expect(summary).toContain('timetable needs conversion');expect(summary).toContain('assets are missing');expect(summary).not.toContain('@fog');expect(summary).not.toContain('24');
 });
 it('distinguishes signal, recording and cab blockers',()=>{
  expect(availabilitySummary('Error: CSV line 1932: signal model needs explicit state semantics')).toBe('Full-route signal behavior needs support.');
  expect(availabilitySummary('Missing sound brake: Brake.wav')).toBe('Some source recordings are missing.');
  expect(availabilitySummary('Panel2 subset; native ATS unsupported')).toBe('Cab and native train features need compatibility work.');
 });
});
