import { describe, it, expect } from 'vitest';
import { instrumentValues, stoppingValues } from '../src/client/display';
import type { SimulationSnapshot } from '../src/core/contracts';
const snapshot: SimulationSnapshot = { tick: 2640, timeSeconds: 44, positionMeters: 775.4, speedMps: 12.5, accelerationMps2: -.4, powerNotch: 2, brakeNotch: 3, doorsOpen: false, paused: false, phase: 'driving', dwellSeconds: 0, stopErrorMeters: null };
describe('live stopping instruments', () => {
  it('converts speed and reports handles, doors and remaining chainage', () => {
    expect(instrumentValues(snapshot, 1100)).toEqual({ speed:'45.0', power:'P2', brake:'B3', doors:'CLOSED', distance:'325' });
  });
  it('uses actual position after arrival instead of the stale opposite-sign stop result', () => {
    expect(instrumentValues({...snapshot, positionMeters:1102.1, stopErrorMeters:1.2, phase:'arrived'},1100)).toMatchObject({distance:'-2'});
  });
  it('keeps whole meters while the continuous guide approaches from below', () => {
    expect(stoppingValues(990,1000)).toMatchObject({distance:'10', near:true, markerPercent:100});
    expect(stoppingValues(1010,1000)).toMatchObject({distance:'-10', near:true, markerPercent:0});
    expect(stoppingValues(997.9,1000)).toMatchObject({distance:'2', direction:'SHORT OF STOP'});
    expect(stoppingValues(997.9,1000).markerPercent).toBeCloseTo(60.5);
    expect(stoppingValues(1000,1000)).toMatchObject({distance:'0', direction:'ON TARGET', markerPercent:50});
  });
  it('hides the guide outside its range and clamps its marker without clamping distance', () => {
    expect(stoppingValues(989.9,1000)).toMatchObject({near:false, markerPercent:100});
    expect(stoppingValues(1020,1000)).toMatchObject({distance:'-20', near:false, markerPercent:0});
  });
  it('retains a supplied station target during dwell and changes when departure supplies the next stop', () => {
    const arrived={...snapshot, positionMeters:1001, phase:'arrived' as const, stopErrorMeters:1};
    expect(instrumentValues(arrived,1000).distance).toBe('-1');
    expect(instrumentValues({...arrived,dwellSeconds:20},1000).distance).toBe('-1');
    expect(instrumentValues({...arrived,phase:'driving'},2000).distance).toBe('999');
  });
  it('avoids a misleading negative zero at the target', () => expect(stoppingValues(1000.001,1000).distance).toBe('0'));
});
