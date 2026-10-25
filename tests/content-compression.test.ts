import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { acceptsGzip, compressedContent } from '../src/server/contentCompression';
let directory: string;
const source = Buffer.from('lossless railway vertex and audio bytes '.repeat(500));
beforeAll(async () => { directory = await mkdtemp(join(tmpdir(), 'mindthecab-http-')); await mkdir(join(directory, 'content/remastered/abc'), { recursive: true }); await writeFile(join(directory, 'content/remastered/abc/world.bin'), source); });
afterAll(async () => { await rm(directory, { recursive: true, force: true }); });
async function request(encoding: string, url = '/content/remastered/abc/world.bin', method = 'GET', middleware?: ReturnType<typeof compressedContent>) {
    return new Promise<{ headers: Record<string, unknown>; body?: Buffer; fallback: boolean }>(resolve => {
        const headers: Record<string, unknown> = { Vary: 'Origin' };
        const response = { setHeader(name: string, value: unknown) { headers[name] = value; }, getHeader(name: string) { return headers[name]; }, end(body?: Buffer) { resolve({ headers, body, fallback: false }); } };
        (middleware ?? compressedContent(directory))({ method, url, headers: { 'accept-encoding': encoding } } as IncomingMessage, response as unknown as ServerResponse, () => resolve({ headers, fallback: true }));
    });
}
describe('immutable asset HTTP representations', () => {
    it('negotiates explicit exclusion before wildcard and rejects invalid qualities', () => {
        expect(acceptsGzip('gzip;q=0, *;q=1')).toBe(false);
        expect(acceptsGzip('br, gzip;q=0.5')).toBe(true);
        expect(acceptsGzip('*;q=.2')).toBe(true);
        expect(acceptsGzip('gzip;q=NaN')).toBe(false);
        expect(acceptsGzip(undefined)).toBe(false);
    });
    it('transfers compressed bytes that decode to the exact hashed source representation', async () => {
        const response = await request('gzip');
        expect(response.fallback).toBe(false); expect(response.headers['Content-Encoding']).toBe('gzip');
        expect(response.headers['Content-Type']).toBe('application/octet-stream');
        expect(response.headers['Content-Length']).toBe(response.body!.length);
        expect(response.body!.length).toBeLessThan(source.length); expect(gunzipSync(response.body!)).toEqual(source);
        expect(response.headers.Vary).toBe('Origin, Accept-Encoding');
    });
    it('keeps identity fallback varied and malformed or mutable URLs safe', async () => {
        expect((await request('gzip;q=0')).headers.Vary).toBe('Origin, Accept-Encoding');
        expect((await request('gzip;q=0')).fallback).toBe(true);
        expect((await request('gzip', '/content/remastered/manifest.json')).fallback).toBe(true);
        expect((await request('gzip', '/content/remastered/abc/%ZZ.bin')).fallback).toBe(true);
        const head = await request('gzip', undefined, 'HEAD'); expect(head.body).toBeUndefined(); expect(head.headers['Content-Encoding']).toBe('gzip');
    });
    it('reuses immutable representations and evicts least-recently-used entries after 64 resources', async () => {
        const middleware = compressedContent(directory);
        const url = '/content/remastered/abc/cache0.bin', file = join(directory, 'content/remastered/abc/cache0.bin');
        await writeFile(file, 'first immutable bytes');
        const first = await request('gzip', url, 'GET', middleware);
        await writeFile(file, 'origin changed deliberately for cache test');
        const cached = await request('gzip', url, 'GET', middleware);
        expect(cached.body).toEqual(first.body);
        for (let index = 1; index <= 65; index++) {
            await writeFile(join(directory, `content/remastered/abc/cache${index}.bin`), `resource ${index}`);
            await request('gzip', `/content/remastered/abc/cache${index}.bin`, 'GET', middleware);
        }
        const evicted = await request('gzip', url, 'GET', middleware);
        expect(gunzipSync(evicted.body!).toString()).toBe('origin changed deliberately for cache test');
    });
});
