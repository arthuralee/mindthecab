import { describe, expect, it } from "vitest";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { decodeLegacy, tokenizeRw, parseVb6Number } from "../src/import/text";
import { importRwRoute } from "../src/import/route";
import { buildTrackBlocks, sampleImportedTrack } from "../src/import/track";
import { createPathResolver } from "../src/import/files";
import { applyCommandOverrides } from "../src/import/overrides";
const options = {
  sourceFile: "fixture.rw",
  sourceSha256: "fixture",
  encoding: "utf-8",
  endMeters: 100,
};
describe("legacy RW compiler independent fixtures", () => {
  it("decodes strict Big5 and preserves parentheses inside paths", () => {
    expect(
      decodeLegacy(Uint8Array.from(Buffer.from("c65bb6edbd75", "hex"))),
    ).toEqual({ text: "觀塘線", encoding: "big5" });
    const parsed = tokenizeRw(
      "[Object]\nFreeObj(1)=isl(shw-tak)/test.b3d\n[Railway]\n10 @freeobj(0,1) @announce(isl(shw-tak)/test.wav)\n@pitch(9)",
    );
    expect(parsed.declarations[0].value).toBe("isl(shw-tak)/test.b3d");
    expect(
      parsed.commands.map((c) => [c.name, c.args, c.distanceMeters, c.line]),
    ).toEqual([
      ["freeobj", ["0", "1"], 10, 4],
      ["announce", ["isl(shw-tak)/test.wav"], 10, 4],
      ["pitch", ["9"], 10, 5],
    ]);
  });
  it("quantizes construction settings to inherited 25m blocks while preserving event chainage", () => {
    const result = importRwRoute(
      "[Object]\nRail(1)=rail.b3d\nFreeObj(1)=sign.b3d\n[Railway]\n0 @railtype(0,1) @curve(100)\n10 @freeobj(0,1)\n40 @pitch(10)\n75 @curve(0)",
      options,
    );
    expect(
      result.geometry.map((b) => [b.startMeters, b.radiusMeters, b.gradient]),
    ).toEqual([
      [0, 100, 0],
      [25, 100, 0.01],
      [50, 100, 0.01],
      [75, 0, 0.01],
    ]);
    const placed = result.placements.find((p) => p.kind === "free")!;
    expect(placed.positionMeters).toBe(10);
    expect(placed.position.x).toBeCloseTo(Math.sin(0.125) * 10, 12);
    expect(placed.position.z).toBeCloseTo(Math.cos(0.125) * 10, 12);
    expect(placed.yawRadians).toBeCloseTo(0.125, 12);
    // Structures use each construction block's chord, not a smooth pose at event10m.
    expect(
      Math.abs(placed.position.x - 100 * (1 - Math.cos(0.1))),
    ).toBeGreaterThan(0.1);
  });
  it("keeps reference source errors visible and blocks unsupported required commands", () => {
    const result = importRwRoute(
      "[Railway]\n0 @freeobj(0,151) @mystery(1)",
      options,
    );
    expect(
      result.report.diagnostics.some((d) => d.code === "UNDEFINED_OBJECT"),
    ).toBe(true);
    expect(
      result.report.diagnostics.some(
        (d) =>
          d.code === "UNSUPPORTED_COMMAND" &&
          d.severity === "error" &&
          d.line === 2,
      ),
    ).toBe(true);
  });
  it("supports signed marker intervals and explicit legacy numeric prefixes", () => {
    const result = importRwRoute(
      "[Railway]\n10 @marker(x.bmp,-20)\n20 @marker(y.bmp,50)",
      options,
    );
    expect(
      result.pendingMarkers.map((m) => [m.startMeters, m.endMeters]),
    ).toEqual([
      [10, 30],
      [0, 20],
    ]);
    expect(parseVb6Number("-1.86.1")).toBe(-1.86);
    expect(parseVb6Number("1.5e2junk")).toBe(150);
    expect(() => parseVb6Number("bad")).toThrow();
  });
  it("computes source arc and sloped geometry at 1mm/0.01degree or better", () => {
    const blocks = buildTrackBlocks(
      Array.from({ length: 4 }, () => ({
        radiusMeters: 100,
        gradient: 0,
        heightMeters: 2,
      })),
    );
    const end = sampleImportedTrack(blocks, 100);
    expect(end.position.x).toBeCloseTo(100 * (1 - Math.cos(1)), 10);
    expect(end.position.z).toBeCloseTo(100 * Math.sin(1), 10);
    expect(end.headingRadians).toBeCloseTo(1, 12);
    const slope = sampleImportedTrack(
      buildTrackBlocks([{ radiusMeters: 0, gradient: 0.75, heightMeters: 2 }]),
      25,
    );
    expect(slope.position).toEqual({ x: 0, y: 15, z: 20 });
    expect(slope.pitchRadians).toBeCloseTo(Math.atan(0.75), 12);
    expect(() => sampleImportedTrack(blocks, 100.001)).toThrow(RangeError);
  });
  it("resolves case-insensitive Windows paths with relative textures, prevents package escape", () => {
    const temp = mkdtempSync(path.join(tmpdir(), "bve-path-"));
    try {
      mkdirSync(path.join(temp, "Object", "Models"), { recursive: true });
      mkdirSync(path.join(temp, "Object", "Texture"));
      writeFileSync(path.join(temp, "Object", "Texture", "Sign.BMP"), "x");
      const resolve = createPathResolver(temp);
      expect(
        resolve(path.join(temp, "Object", "Models"), "..\\texture\\sign.bmp"),
      ).toBe(path.join(temp, "Object", "Texture", "Sign.BMP"));
      expect(resolve(temp, "missing.bmp")).toBeUndefined();
      expect(() => resolve(temp, "../outside.bmp")).toThrow("escapes");
    } finally {
      rmSync(temp, { recursive: true });
    }
  });
  it("is semantically repeatable with stable ids and source diagnostics", () => {
    const text =
      "[Object]\nRail(1)=rail.b3d\n[Railway]\n0 @railtype(0,1)\n50 @curve(500)";
    expect(importRwRoute(text, options)).toEqual(importRwRoute(text, options));
  });
});

it("binds explicit repairs to exact source hashes, line, command and arguments", () => {
  const commands = tokenizeRw("[Railway]\n0 @station(Central,,,ATS,)").commands;
  const override = {
    id: "repair",
    sourceSha256: "abc",
    line: 2,
    command: "station",
    expectedArguments: ["Central", "", "", "ATS", ""],
    replacementArguments: ["Central", "", "", "0", "ATS", ""],
    reason: "fixture",
  };
  expect(applyCommandOverrides(commands, "abc", [override])[0].args).toEqual([
    "Central",
    "",
    "",
    "0",
    "ATS",
    "",
  ]);
  expect(commands[0].args).toEqual(["Central", "", "", "ATS", ""]);
  expect(() => applyCommandOverrides(commands, "changed", [override])).toThrow(
    "source hash changed",
  );
  expect(() =>
    applyCommandOverrides(commands, "abc", [{ ...override, line: 3 }]),
  ).toThrow("missing or ambiguous");
});
it("rejects invalid FreeObj numbers and diagnoses missing required structure definitions", () => {
  expect(() =>
    importRwRoute("[Railway]\n0 @freeobj(0,1,NaN)", options),
  ).toThrow("not finite");
  expect(() => importRwRoute("[Railway]\n0 @rail(1.5,0,0,1)", options)).toThrow(
    "integer",
  );
  const result = importRwRoute(
    "[Railway]\n0 @railtype(0,9) @wall(0,0,8) @ground(7) @adhesion(150)",
    options,
  );
  expect(
    result.report.diagnostics
      .filter((d) => d.severity === "error")
      .map((d) => d.line),
  ).toEqual([2, 2, 2, 2]);
  expect(result.adhesionEvents).toEqual([
    { positionMeters: 0, multiplier: 1.5 },
  ]);
});
it("placement ids survive unrelated additional earlier objects on existing source lines", () => {
  const before =
    "[Object]\nFreeObj(1)=one.b3d\nFreeObj(2)=two.b3d\n[Railway]\n0 @freeobj(0,1)\n25 @freeobj(0,2)";
  const after = before.replace(
    "0 @freeobj(0,1)",
    "0 @freeobj(0,1) @freeobj(0,1,5)",
  );
  expect(
    importRwRoute(before, options).placements.find(
      (p) => p.assetId === "freeobj:2",
    )?.id,
  ).toBe(
    importRwRoute(after, options).placements.find(
      (p) => p.assetId === "freeobj:2",
    )?.id,
  );
});
