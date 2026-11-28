import { describe, it, expect } from 'vitest';
import { stoppingValues } from '../src/client/display';
describe('live stopping instruments', () => {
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
  it('avoids a misleading negative zero at the target', () => expect(stoppingValues(1000.001,1000).distance).toBe('0'));
});
