import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { ImportedStop } from "../src/content/imported";
import type { RouteDefinition } from "../src/core/contracts";
import { createService } from "../src/core/service";
import { parseTrainDat } from "../src/import/train";
import { a246Characteristics } from "./fixtures/a246-characteristics";
const reference = readFileSync(
  new URL("./fixtures/openbve-1.14.1.2-trajectories.csv", import.meta.url),
  "utf8",
)
  .trim()
  .split("\n")
  .slice(1)
  .map((line) => {
    const [profile, brake, tick, position, speed, pressure] = line.split(",");
    return {
      profile,
      brake,
      tick: Number(tick),
      position: Number(position),
      speed: Number(speed),
      pressure: Number(pressure),
    };
  });
const train = parseTrainDat(a246Characteristics);
const stops: ImportedStop[] = [
  {
    id: "origin",
    name: "Origin",
    positionMeters: 0,
    arrivalSeconds: 0,
    departureSeconds: 0,
    dwellSeconds: 0,
    doorSide: "left",
    sourceLine: 1,
  },
  {
    id: "end",
    name: "End",
    positionMeters: 10000,
    arrivalSeconds: 1000,
    departureSeconds: 1000,
    dwellSeconds: 20,
    doorSide: "left",
    sourceLine: 2,
  },
];

describe("normalized official eight-car reference trajectories (targets set before evaluation)", () => {
  for (const profile of ["flat", "transition"])
    for (const emergency of [false, true]) {
      it(`${profile} ${emergency ? "emergency" : "service"} stays within2m/.05m/s over acceleration,coast,braking`, () => {
        const segments =
          profile === "flat"
            ? [
                {
                  id: "flat",
                  lengthMeters: 20000,
                  gradient: 0,
                  curvaturePerMeter: 0,
                },
              ]
            : [
                {
                  id: "flat",
                  lengthMeters: 100,
                  gradient: 0,
                  curvaturePerMeter: 0,
                },
                {
                  id: "grade",
                  lengthMeters: 100,
                  gradient: 0.03,
                  curvaturePerMeter: 0,
                },
                {
                  id: "flat2",
                  lengthMeters: 20000,
                  gradient: 0,
                  curvaturePerMeter: 0,
                },
              ];
        const route: RouteDefinition = {
          schemaVersion: 1,
          id: "benchmark",
          name: "Benchmark",
          speedLimitMps: 100,
          segments,
          stations: [],
        };
        const sim = createService(route, train, {
          startPositionMeters: 0,
          initialSpeedMps: 0,
          stops,
        });
        const rows = reference.filter(
          (row) =>
            row.profile === `normalized-${profile}` &&
            row.brake === (emergency ? "emergency" : "service"),
        );
        expect(rows).toHaveLength(120);
        const byTick = new Map(rows.map((row) => [row.tick, row]));
        for (let tick = 0; tick < 3600; tick++) {
          if (tick === 0) sim.dispatch({ type: "setPower", notch: 3 });
          if (tick === 1200) sim.dispatch({ type: "setPower", notch: 0 });
          if (tick === 1800)
            sim.dispatch(
              emergency
                ? { type: "emergency", active: true }
                : { type: "setBrake", notch: 3 },
            );
          sim.step();
          const expected = byTick.get(tick + 1);
          if (expected) {
            expect(
              Math.abs(sim.state.positionMeters - expected.position),
            ).toBeLessThanOrEqual(2);
            expect(
              Math.abs(sim.state.speedMps - expected.speed),
            ).toBeLessThanOrEqual(0.05);
          }
        }
        expect(sim.state.speedMps).toBe(0);
        expect(
          Math.abs(sim.state.positionMeters - rows.at(-1)!.position),
        ).toBeLessThanOrEqual(2);
      });
    }
});
