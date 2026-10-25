import type { RouteDefinition, TrackSample, Vector3 } from "../src/core/contracts";
const oldRouteLength = (route: RouteDefinition): number =>
  route.segments.reduce((sum, segment) => sum + segment.lengthMeters, 0);
/** Curvature is heading change per horizontal meter. Gradient is rise/horizontal run.
 * Distances outside the closed route domain throw. Internal joins use the following
 * segment; position is continuous, tangent is continuous only when grades agree.
 */
function oldSampleTrack(
  route: RouteDefinition,
  distanceMeters: number,
): TrackSample {
  const length = oldRouteLength(route);
  if (
    !Number.isFinite(distanceMeters) ||
    distanceMeters < 0 ||
    distanceMeters > length ||
    !route.segments.length
  )
    throw new RangeError(
      `Track distance ${distanceMeters} outside [0, ${length}]`,
    );
  let position: Vector3 = { x: 0, y: 0, z: 0 };
  let heading = 0;
  let remaining = distanceMeters;
  for (let i = 0; i < route.segments.length; i++) {
    const segment = route.segments[i];
    const consumed = Math.min(remaining, segment.lengthMeters);
    const horizontal = consumed / Math.hypot(1, segment.gradient);
    const turn = segment.curvaturePerMeter * horizontal;
    // Stable midpoint form avoids cancellation for near-straight arcs.
    const half = turn / 2;
    const sinc =
      Math.abs(half) < 1e-8 ? 1 - (half * half) / 6 : Math.sin(half) / half;
    position = {
      x: position.x + horizontal * sinc * Math.sin(heading + half),
      y: position.y + horizontal * segment.gradient,
      z: position.z + horizontal * sinc * Math.cos(heading + half),
    };
    heading += turn;
    remaining -= consumed;
    if (
      i === route.segments.length - 1 ||
      (remaining === 0 && consumed < segment.lengthMeters)
    ) {
      const pitch = Math.atan(segment.gradient);
      return {
        position,
        tangent: {
          x: Math.sin(heading) * Math.cos(pitch),
          y: Math.sin(pitch),
          z: Math.cos(heading) * Math.cos(pitch),
        },
        headingRadians: heading,
        pitchRadians: pitch,
        gradient: segment.gradient,
        segmentId: segment.id,
        distanceMeters,
      };
    }
  }
  throw new RangeError("Unable to sample invalid route geometry");
}

import {expect,it} from 'vitest';
import {compileTrack,sampleTrack} from '../src/core/track';
it('indexed sampling agrees with the original analytic walk across long mixed curves and slopes',()=>{
 const route:RouteDefinition={schemaVersion:1,id:'long',name:'long',stations:[],speedLimitMps:30,segments:Array.from({length:2500},(_,i)=>({id:`block-${i}`,lengthMeters:25,curvaturePerMeter:i%5===0?1/125:i%7===0?-1/75:0,gradient:i%3===0?.03:i%4===0?-.02:0}))};
 const indexed=compileTrack(route);
 for(const distance of [0,25,50,75,100,100.125,1200,5320.13,25000,62475,62500]){
  const actual=sampleTrack(route,distance),expected=oldSampleTrack(route,distance);
  expect(actual.segmentId).toBe(expected.segmentId);expect(actual.gradient).toBe(expected.gradient);
  for(const axis of ['x','y','z']as const){expect(actual.position[axis]).toBeCloseTo(expected.position[axis],8);expect(actual.tangent[axis]).toBeCloseTo(expected.tangent[axis],12);}
  expect(actual.headingRadians).toBeCloseTo(expected.headingRadians,12);
  expect(indexed.gradientAt(distance)).toBe(expected.gradient);
 }
 expect(indexed.gradientAt(-100)).toBe(route.segments[0].gradient);
 expect(indexed.gradientAt(100000)).toBe(route.segments.at(-1)!.gradient);
 expect(compileTrack(route)).toBe(indexed);
});
