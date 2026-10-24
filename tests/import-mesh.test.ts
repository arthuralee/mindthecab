import { describe, expect, it } from "vitest";
import { inflateSync } from "node:zlib";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createContentOutput } from "../src/import/output";
import { parseB3d } from "../src/import/b3d";
import { toGltf } from "../src/import/gltf";
import { decodeBmp, encodePng } from "../src/import/image";
describe("B3D and browser asset conversion", () => {
  it("preserves face sidedness, color alpha, texture paths and UVs", () => {
    const mesh = parseB3d(
      "[MeshBuilder]\nVertex 0,0,0\nVertex 1,0,0\nVertex 0,1,0\nFace2 0,1,2\nColor 128,64,32,127\nLoad ../Texture/test.bmp\nTransparent 0,0,255\nCoordinates 1,0.75,0.25",
    )[0];
    expect(mesh.faces[0].doubleSided).toBe(true);
    expect(mesh.faces[0].material.color).toEqual([
      128 / 255,
      64 / 255,
      32 / 255,
      127 / 255,
    ]);
    expect(mesh.faces[0].material.texture).toBe("../Texture/test.bmp");
    expect(mesh.faces[0].material.transparent).toEqual([0, 0, 255]);
    expect(mesh.vertices[1].uv).toEqual([0.75, 0.25]);
    const gltf = toGltf([mesh], () => "../textures/test.png");
    const material = (gltf.json.materials as any[])[0];
    expect(material.doubleSided).toBe(true);
    expect(material.alphaMode).toBe("BLEND");
    expect(material.pbrMetallicRoughness.baseColorFactor[0]).toBeCloseTo(
      0.21586050011389926,
      12,
    );
    expect(material.pbrMetallicRoughness.baseColorFactor[3]).toBe(127 / 255);
    expect((gltf.json.images as any[])[0].uri).toBe("../textures/test.png");
    expect(gltf.textureUrls).toEqual(["../textures/test.png"]);
  });
  it("applies rotate then translate in source order without moving other builders", () => {
    const meshes = parseB3d(
      "[MeshBuilder]\nVertex 1,0,0\nVertex 0,1,0\nVertex 0,0,1\nFace 0,1,2\nRotate 0,0,1,90\nTranslate 3,4,5\n[MeshBuilder]\nVertex 0,0,0",
    );
    expect(meshes[0].vertices[0].position[0]).toBeCloseTo(3, 12);
    expect(meshes[0].vertices[0].position[1]).toBeCloseTo(5, 12);
    expect(meshes[0].vertices[0].position[2]).toBe(5);
    expect(meshes[1].vertices[0].position).toEqual([0, 0, 0]);
  });
  it("constructs cylinder radii, signed caps and height in native units", () => {
    const mesh = parseB3d("[MeshBuilder]\nCylinder 4,-1,2,6")[0];
    expect(mesh.vertices.length).toBe(8);
    expect(mesh.vertices[0].position).toEqual([1, 3, 0]);
    expect(mesh.vertices[1].position).toEqual([2, -3, 0]);
    expect(mesh.vertices[2].position[2]).toBeCloseTo(1, 12);
    expect(mesh.faces.at(-1)?.flatShaded).toBe(true);
    expect(mesh.faces.length).toBe(5); // 4 sides + only positive lower radius cap
  });
  it("exports RH coordinates and reverses face winding while retaining v=0 at image top", () => {
    const mesh = parseB3d(
      "[MeshBuilder]\nVertex 0,0,2\nVertex 1,0,2\nVertex 0,1,2\nFace 0,1,2\nCoordinates 0,.25,.75",
    );
    const gltf = toGltf(mesh, () => undefined),
      data = Buffer.from(gltf.binary);
    expect([
      data.readFloatLE(0),
      data.readFloatLE(4),
      data.readFloatLE(8),
    ]).toEqual([0, 0, 2]);
    expect([
      data.readFloatLE(12),
      data.readFloatLE(16),
      data.readFloatLE(20),
    ]).toEqual([0, 1, 2]);
    expect([
      data.readFloatLE(24),
      data.readFloatLE(28),
      data.readFloatLE(32),
    ]).toEqual([-1, 0, 2]);
    // Babylon8 glTF AUTO root converts RH to LH by reflecting X. Recovered source point is (1,0,2).
    expect(-data.readFloatLE(24)).toBe(1);
    const views = gltf.json.bufferViews as any[];
    const accessors = gltf.json.accessors as any[];
    const uv = views[accessors[2].bufferView].byteOffset;
    expect(data.readFloatLE(uv)).toBe(0.25);
    expect(data.readFloatLE(uv + 4)).toBe(0.75);
  });
  it("fails unsupported required commands and malformed geometry with context", () => {
    expect(() =>
      parseB3d("[MeshBuilder]\nVertex 0,0,0\nFace 0,1,2", "fixture.b3d"),
    ).toThrow("fixture.b3d:3");
    expect(() => parseB3d("[MeshBuilder]\nUnsupported 1")).toThrow(
      "unsupported required",
    );
  });
  it("decodes BMP bottom-up rows and writes PNG color-key alpha without flipping UV image orientation", () => {
    const bmp = Buffer.alloc(70);
    bmp.write("BM");
    bmp.writeUInt32LE(70, 2);
    bmp.writeUInt32LE(54, 10);
    bmp.writeUInt32LE(40, 14);
    bmp.writeInt32LE(2, 18);
    bmp.writeInt32LE(2, 22);
    bmp.writeUInt16LE(1, 26);
    bmp.writeUInt16LE(24, 28);
    // BMP bottom row: blue,white; top row: red,green. Stride8.
    bmp.set([255, 0, 0, 255, 255, 255, 0, 0, 0, 0, 255, 0, 255, 0, 0, 0], 54);
    const image = decodeBmp(bmp);
    expect([...image.pixels]).toEqual([
      255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255,
    ]);
    const png = Buffer.from(encodePng(image, [0, 0, 255]));
    expect(png.subarray(0, 8)).toEqual(
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    );
    let cursor = 8,
      idat: Buffer | undefined;
    while (cursor < png.length) {
      const length = png.readUInt32BE(cursor);
      if (png.toString("ascii", cursor + 4, cursor + 8) === "IDAT")
        idat = png.subarray(cursor + 8, cursor + 8 + length);
      cursor += 12 + length;
    }
    const rows = inflateSync(idat!);
    expect([...rows.subarray(1, 9)]).toEqual([255, 0, 0, 255, 0, 255, 0, 255]);
    expect(rows[9 + 1 + 3]).toBe(0);
    expect(encodePng(image, [0, 0, 255])).toEqual(
      encodePng(image, [0, 0, 255]),
    );
  });
});

it("refuses unrelated/source output and preserves previous generated build on conversion failure", () => {
  const temp = mkdtempSync(path.join(tmpdir(), "bve-output-"));
  try {
    const library = path.join(temp, "library"),
      repository = path.join(temp, "repo"),
      unrelated = path.join(temp, "unrelated"),
      generated = path.join(temp, "generated");
    for (const folder of [library, repository, unrelated, generated])
      mkdirSync(folder);
    writeFileSync(path.join(unrelated, "keep.txt"), "keep");
    expect(() => createContentOutput(unrelated, library, repository)).toThrow(
      "unrelated",
    );
    expect(() =>
      createContentOutput(path.join(library, "new"), library, repository),
    ).toThrow("Unsafe");
    expect(() => createContentOutput(repository, library, repository)).toThrow(
      "Unsafe",
    );
    writeFileSync(
      path.join(generated, "manifest.json"),
      JSON.stringify({ schemaVersion: 2, id: "island-line-a246" }),
    );
    writeFileSync(path.join(generated, "old.txt"), "old");
    const failed = createContentOutput(generated, library, repository);
    writeFileSync(path.join(failed.directory, "partial.txt"), "partial");
    failed.discard();
    expect(readFileSync(path.join(generated, "old.txt"), "utf8")).toBe("old");
    const complete = createContentOutput(generated, library, repository);
    writeFileSync(path.join(complete.directory, "new.txt"), "new");
    complete.publish();
    expect(readFileSync(path.join(generated, "new.txt"), "utf8")).toBe("new");
    expect(readFileSync(path.join(unrelated, "keep.txt"), "utf8")).toBe("keep");
  } finally {
    rmSync(temp, { recursive: true });
  }
});

it("matches nearest palette entry for native oldtransparencymode rather than requiring exactRGB key", () => {
  const bmp = Buffer.alloc(66);
  bmp.write("BM");
  bmp.writeUInt32LE(66, 2);
  bmp.writeUInt32LE(62, 10);
  bmp.writeUInt32LE(40, 14);
  bmp.writeInt32LE(2, 18);
  bmp.writeInt32LE(1, 22);
  bmp.writeUInt16LE(1, 26);
  bmp.writeUInt16LE(8, 28);
  bmp.writeUInt32LE(2, 46);
  bmp.set([128, 0, 0, 0, 0, 0, 255, 0, 0, 1, 0, 0], 54);
  const image = decodeBmp(bmp);
  expect(image.palette).toEqual([
    [0, 0, 128],
    [255, 0, 0],
  ]);
  expect([...image.paletteIndices!]).toEqual([0, 1]);
  const png = Buffer.from(encodePng(image, [0, 0, 255]));
  let cursor = 8,
    rows: Buffer | undefined;
  while (cursor < png.length) {
    const length = png.readUInt32BE(cursor);
    if (png.toString("ascii", cursor + 4, cursor + 8) === "IDAT")
      rows = inflateSync(png.subarray(cursor + 8, cursor + 8 + length));
    cursor += length + 12;
  }
  expect([...rows!]).toEqual([0, 0, 0, 0, 0, 255, 0, 0, 255]);
});
