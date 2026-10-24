import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { accelerationAt, parseTrainDat } from "../src/import/train";
import { electricBrakePressureStep } from "../src/core/service";
import { a246Characteristics } from "./fixtures/a246-characteristics";
const train = parseTrainDat(a246Characteristics);
const rows = readFileSync(
  new URL("./fixtures/openbve-1.14.1.2-components.csv", import.meta.url),
  "utf8",
)
  .trim()
  .split("\n")
  .slice(1)
  .map((line) => {
    const [kind, name, tick, speed, value] = line.split(",");
    return {
      kind,
      name: name!,
      tick: Number(tick),
      speed: Number(speed),
      value: Number(value),
    };
  });
describe("official OpenBVE1.14.1.2 executable component measurements", () => {
  it("matches all15 traction values within predeclared1e-12m/s²", () => {
    for (const row of rows.filter((r) => r.kind === "acceleration"))
      expect(
        Math.abs(
          accelerationAt(
            train.accelerationCurves[Number(row.name.slice(-1)) - 1]!,
            row.speed,
          ) - row.value,
        ),
      ).toBeLessThan(1e-12);
  });
  it("matches all21 pressure checkpoints within predeclared1e-6Pa", () => {
    for (const name of [
      "service-low-speed",
      "service-high-speed",
      "emergency",
    ]) {
      const expected = rows.filter(
        (r) => r.kind === "pressure" && r.name === name,
      );
      let pressure = 0;
      for (let tick = 1; tick <= 300; tick++) {
        const emergency = name === "emergency";
        const target = emergency
          ? 350000
          : name === "service-high-speed" || tick >= 121
            ? 0
            : 320000;
        pressure = electricBrakePressureStep(
          train,
          pressure,
          target,
          emergency,
        );
        const reference = expected.find((row) => row.tick === tick);
        if (reference)
          expect(Math.abs(pressure - reference.value)).toBeLessThan(1e-6);
      }
    }
  });
});
