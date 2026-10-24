import type { RouteDefinition, TrackSample, Vector3 } from "./contracts";
export const routeLength = (route: RouteDefinition): number =>
  route.segments.reduce((sum, segment) => sum + segment.lengthMeters, 0);
/** Curvature is heading change per horizontal meter. Gradient is rise/horizontal run.
 * Distances outside the closed route domain throw. Internal joins use the following
 * segment; position is continuous, tangent is continuous only when grades agree.
 */
export function sampleTrack(
  route: RouteDefinition,
  distanceMeters: number,
): TrackSample {
  const length = routeLength(route);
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
