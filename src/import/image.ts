// OpenBVE legacy palette transparency semantics adapted; see docs/licenses/OpenBVE-BSD-2-Clause.txt.
import { deflateSync } from "node:zlib";
export interface RgbaImage {
  width: number;
  height: number;
  pixels: Uint8Array;
  palette?: [number, number, number][];
  paletteIndices?: Uint8Array;
}
/** Windows BI_RGB BMP1/4/8/24/32; reject unsupported encodings explicitly. */
export function decodeBmp(bytes: Uint8Array): RgbaImage {
  const b = Buffer.from(bytes),
    offset = b.readUInt32LE(10),
    header = b.readUInt32LE(14),
    width = b.readInt32LE(18),
    signedHeight = b.readInt32LE(22),
    height = Math.abs(signedHeight),
    depth = b.readUInt16LE(28),
    compression = b.readUInt32LE(30);
  if (
    b.toString("ascii", 0, 2) !== "BM" ||
    header < 40 ||
    width <= 0 ||
    height <= 0 ||
    ![1, 4, 8, 24, 32].includes(depth) ||
    compression !== 0
  )
    throw new Error("Unsupported BMP: requires Windows BI_RGB 1/4/8/24/32-bit");
  if (width * height > 64 * 1024 * 1024)
    throw new Error("BMP dimensions exceed conversion limit");
  const stride = Math.ceil((width * depth) / 32) * 4;
  if (offset + stride * height > b.length)
    throw new Error("Truncated BMP pixel data");
  const pixels = new Uint8Array(width * height * 4);
  const palette =
    depth <= 8
      ? Array.from(
          {
            length: Math.min(
              b.readUInt32LE(46) || 2 ** depth,
              Math.floor((offset - 14 - header) / 4),
            ),
          },
          (_, i): [number, number, number] => {
            const p = 14 + header + i * 4;
            return [b[p + 2], b[p + 1], b[p]];
          },
        )
      : undefined;
  const paletteIndices = palette ? new Uint8Array(width * height) : undefined;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const row = offset + (signedHeight > 0 ? height - 1 - y : y) * stride;
      let r: number, g: number, blue: number;
      if (depth >= 24) {
        const p = row + x * (depth / 8);
        blue = b[p];
        g = b[p + 1];
        r = b[p + 2];
      } else {
        let index: number;
        if (depth === 8) index = b[row + x];
        else if (depth === 4)
          index = (b[row + (x >> 1)] >> (x % 2 === 0 ? 4 : 0)) & 15;
        else index = (b[row + (x >> 3)] >> (7 - (x % 8))) & 1;
        paletteIndices![y * width + x] = index;
        const p = 14 + header + index * 4;
        if (p + 3 > offset)
          throw new Error("BMP palette index outside palette");
        blue = b[p];
        g = b[p + 1];
        r = b[p + 2];
      }
      const target = 4 * (y * width + x);
      pixels.set([r, g, blue, 255], target);
    }
  return {
    width,
    height,
    pixels,
    ...(palette ? { palette, paletteIndices } : {}),
  };
}
function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++)
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
export function encodePng(
  image: RgbaImage,
  colorKey?: readonly number[],
): Uint8Array {
  let transparentPaletteIndex = -1;
  if (colorKey && image.palette?.length) {
    const difference = (color: readonly number[]) =>
      Math.floor(Math.hypot(...color.map((v, i) => v - colorKey[i])));
    const exact = image.palette.findIndex((c) =>
      c.every((v, i) => v === colorKey[i]),
    );
    const distance =
      exact >= 0 ? 0 : Math.min(...image.palette.map(difference));
    transparentPaletteIndex =
      exact >= 0
        ? exact
        : image.palette.findIndex((c) => difference(c) === distance);
  }
  const chunk = (kind: string, data: Uint8Array) => {
    const type = Buffer.from(kind),
      content = Buffer.concat([type, data]),
      head = Buffer.alloc(4),
      tail = Buffer.alloc(4);
    head.writeUInt32BE(data.length);
    tail.writeUInt32BE(crc32(content));
    return Buffer.concat([head, content, tail]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(image.width, 0);
  header.writeUInt32BE(image.height, 4);
  header[8] = 8;
  header[9] = 6;
  const raw = Buffer.alloc((image.width * 4 + 1) * image.height);
  for (let y = 0; y < image.height; y++)
    for (let x = 0; x < image.width; x++) {
      const i = (y * image.width + x) * 4,
        p = y * (image.width * 4 + 1) + 1 + x * 4;
      raw.set(image.pixels.subarray(i, i + 4), p);
      const transparent =
        colorKey &&
        (image.paletteIndices && transparentPaletteIndex >= 0
          ? image.paletteIndices[y * image.width + x] ===
            transparentPaletteIndex
          : colorKey.every((v, j) => v === image.pixels[i + j]));
      if (transparent) raw.set([0, 0, 0, 0], p);
    }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", new Uint8Array()),
  ]);
}
