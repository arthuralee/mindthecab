import { describe, expect, it } from "vitest";
import { sampleTrack, routeLength } from "../src/core/track";
import { syntheticRoute } from "../src/content/synthetic";
import type { RouteDefinition, TrackSegment } from "../src/core/contracts";
const route = (segments: TrackSegment[]): RouteDefinition => ({
  ...syntheticRoute,
  segments,
  stations: [],
});
const segment = (
  lengthMeters: number,
  curvaturePerMeter = 0,
  gradient = 0,
): TrackSegment => ({ id: "test", lengthMeters, curvaturePerMeter, gradient });
describe("analytic track sampling, tolerance 1 mm / 0.01 degree", () => {
  it("straight points forward from origin", () => {
    const p = sampleTrack(route([segment(100)]), 75);
    expect(p.position).toEqual({ x: 0, y: 0, z: 75 });
    expect(p.tangent).toEqual({ x: 0, y: 0, z: 1 });
    expect(p.headingRadians).toBe(0);
  });
  it("quarter-circle radius 100, independently expected endpoint and tangent", () => {
    const p = sampleTrack(route([segment(50 * Math.PI, 0.01)]), 50 * Math.PI);
    expect(Math.abs(p.position.x - 100)).toBeLessThan(0.001);
    expect(Math.abs(p.position.z - 100)).toBeLessThan(0.001);
    expect(Math.abs(p.headingRadians - Math.PI / 2)).toBeLessThan(
      Math.PI / 18000,
    );
    expect(p.tangent.x).toBeCloseTo(1, 12);
    expect(p.tangent.z).toBeCloseTo(0, 12);
  });
  it("negative arc curves left", () => {
    const p = sampleTrack(route([segment(50 * Math.PI, -0.01)]), 50 * Math.PI);
    expect(p.position.x).toBeCloseTo(-100, 10);
    expect(p.position.z).toBeCloseTo(100, 10);
  });
  it("3:4:5 slope uses 3D chainage", () => {
    const p = sampleTrack(route([segment(100, 0, 0.75)]), 100);
    expect(p.position).toEqual({ x: 0, y: 60, z: 80 });
    expect(p.tangent.y).toBeCloseTo(0.6, 12);
    expect(p.pitchRadians).toBeCloseTo(Math.atan(0.75), 12);
  });
  it("sloped arc separates horizontal arc from chainage", () => {
    const p = sampleTrack(
      route([segment(62.5 * Math.PI, 0.01, 0.75)]),
      62.5 * Math.PI,
    );
    expect(p.position.x).toBeCloseTo(100, 10);
    expect(p.position.z).toBeCloseTo(100, 10);
    expect(p.position.y).toBeCloseTo(37.5 * Math.PI, 10);
  });
  it("joins preserve position and same-grade tangent, grade changes explicitly kink", () => {
    let d = 0;
    for (let i = 0; i < syntheticRoute.segments.length - 1; i++) {
      d += syntheticRoute.segments[i].lengthMeters;
      const before = sampleTrack(syntheticRoute, d - 1e-7),
        at = sampleTrack(syntheticRoute, d),
        after = sampleTrack(syntheticRoute, d + 1e-7);
      for (const k of ["x", "y", "z"] as const) {
        expect(Math.abs(before.position[k] - at.position[k])).toBeLessThan(
          0.001,
        );
        expect(Math.abs(after.position[k] - at.position[k])).toBeLessThan(
          0.001,
        );
      }
      expect(at.segmentId).toBe(syntheticRoute.segments[i + 1].id);
      expect(at.headingRadians).toBeCloseTo(before.headingRadians, 7);
      if (
        syntheticRoute.segments[i].gradient ===
        syntheticRoute.segments[i + 1].gradient
      )
        expect(at.pitchRadians).toBe(before.pitchRadians);
      else expect(at.gradient).toBe(syntheticRoute.segments[i + 1].gradient);
    }
  });
  it("closed domain includes endpoints and rejects invalid distances", () => {
    expect(routeLength(syntheticRoute)).toBe(1200);
    expect(sampleTrack(syntheticRoute, 0).position).toEqual({
      x: 0,
      y: 0,
      z: 0,
    });
    expect(sampleTrack(syntheticRoute, 1200).segmentId).toBe("arrival");
    for (const d of [-1, 1200.001, NaN, Infinity])
      expect(() => sampleTrack(syntheticRoute, d)).toThrow(RangeError);
  });
});

it("samples the exact closed endpoint with fractional segment lengths", () => {
  const r = route([segment(0.1), segment(0.2), segment(0.3)]);
  expect(sampleTrack(r, routeLength(r)).position.z).toBeCloseTo(0.6, 14);
  expect(() => sampleTrack(r, routeLength(r) + 1e-9)).toThrow(RangeError);
});
