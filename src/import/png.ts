import { inflateSync } from 'node:zlib';
import type { RgbaImage } from './image';
/** Decode non-interlaced source PNGs to the same RGBA texture input as BMP. */
export function decodePng(bytes: Uint8Array): RgbaImage {
    const data = Buffer.from(bytes);
    if (!data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
        throw new Error('Invalid PNG signature');
    let width = 0, height = 0, depth = 0, type = 0;
    let palette: [
        number,
        number,
        number
    ][] | undefined;
    let transparency: Buffer | undefined;
    const compressed: Buffer[] = [];
    for (let offset = 8; offset + 12 <= data.length;) {
        const length = data.readUInt32BE(offset), name = data.toString('ascii', offset + 4, offset + 8);
        if (offset + length + 12 > data.length)
            throw new Error('Truncated PNG chunk');
        const chunk = data.subarray(offset + 8, offset + 8 + length);
        if (name === 'IHDR') {
            width = chunk.readUInt32BE(0);
            height = chunk.readUInt32BE(4);
            depth = chunk[8];
            type = chunk[9];
            if (chunk[10] !== 0 || chunk[11] !== 0 || chunk[12] !== 0)
                throw new Error('Unsupported PNG compression, filtering or interlace');
        }
        else if (name === 'PLTE')
            palette = Array.from({ length: chunk.length / 3 }, (_, i) => [chunk[i * 3], chunk[i * 3 + 1], chunk[i * 3 + 2]]);
        else if (name === 'tRNS')
            transparency = chunk;
        else if (name === 'IDAT')
            compressed.push(chunk);
        offset += length + 12;
        if (name === 'IEND')
            break;
    }
    const channels = ({ 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 } as Record<number, number>)[type];
    if (!width || !height || width * height > 64 * 1024 * 1024 || !channels || ![1, 2, 4, 8].includes(depth) || (type !== 0 && type !== 3 && depth !== 8) || (type === 3 && !palette))
        throw new Error('Unsupported PNG pixel layout');
    const stride = Math.ceil(width * channels * depth / 8), bpp = Math.max(1, Math.ceil(channels * depth / 8));
    const raw = inflateSync(Buffer.concat(compressed), { maxOutputLength: (stride + 1) * height });
    if (raw.length !== (stride + 1) * height)
        throw new Error('Truncated PNG pixels');
    const rows = Buffer.alloc(stride * height);
    const paeth = (a: number, b: number, c: number) => { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; };
    for (let y = 0; y < height; y++)
        for (let x = 0; x < stride; x++) {
            const filter = raw[y * (stride + 1)], value = raw[y * (stride + 1) + 1 + x];
            const a = x >= bpp ? rows[y * stride + x - bpp] : 0, b = y ? rows[(y - 1) * stride + x] : 0, c = y && x >= bpp ? rows[(y - 1) * stride + x - bpp] : 0;
            const predictor = [0, a, b, Math.floor((a + b) / 2), paeth(a, b, c)][filter];
            if (predictor === undefined)
                throw new Error('Invalid PNG row filter');
            rows[y * stride + x] = (value + predictor) & 255;
        }
    const pixels = new Uint8Array(width * height * 4), indices = type === 3 ? new Uint8Array(width * height) : undefined;
    for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
            const target = (y * width + x) * 4, source = y * stride + x * channels;
            if (type === 3 || type === 0) {
                const sample = depth === 8 ? rows[y * stride + x] : (rows[y * stride + Math.floor(x * depth / 8)] >> (8 - depth - (x * depth) % 8)) & ((1 << depth) - 1);
                if (type === 3) {
                    const color = palette![sample];
                    if (!color)
                        throw new Error('PNG palette index out of range');
                    pixels.set([...color, transparency?.[sample] ?? 255], target);
                    indices![y * width + x] = sample;
                }
                else {
                    const gray = Math.round(sample * 255 / ((1 << depth) - 1));
                    pixels.set([gray, gray, gray, transparency && sample === transparency.readUInt16BE(0) ? 0 : 255], target);
                }
            }
            else if (type === 2) {
                const color = [rows[source], rows[source + 1], rows[source + 2]];
                pixels.set([...color, transparency && color.every((v, i) => v === transparency!.readUInt16BE(i * 2)) ? 0 : 255], target);
            }
            else if (type === 4)
                pixels.set([rows[source], rows[source], rows[source], rows[source + 1]], target);
            else
                pixels.set(rows.subarray(source, source + 4), target);
        }
    return { width, height, pixels, ...(palette ? { palette, paletteIndices: indices } : {}) };
}
