import {describe, expect, it, vi} from 'vitest';
import {handleRequest} from '../src/worker/index';

function fixture() {
  const files = new Map<string, Uint8Array>([
    ['content/catalog.json', new TextEncoder().encode('{"schemaVersion":1}')],
    ['content/packages/routes/island/v1/manifest.json', new TextEncoder().encode('{"route":true}')],
  ]);
  const reads: string[] = [], cached = new Map<string, Response>();
  const bucket = {
    head: async (key: string) => files.has(key) ? {size: files.get(key)!.length, etag: 'etag-' + key} : null,
    get: async (key: string, options?: {range?: {offset: number; length: number}}) => {
      reads.push(key);
      const bytes = files.get(key); if (!bytes) return null;
      const slice = options?.range ? bytes.slice(options.range.offset, options.range.offset + options.range.length) : bytes;
      return {body: new Blob([slice as BlobPart]).stream(), size: bytes.length, etag: 'etag-' + key};
    },
  };
  const cache = {match: async (request: Request) => cached.get(request.url)?.clone(), put: async (request: Request, response: Response) => {cached.set(request.url, response.clone()); await response.arrayBuffer();}} as unknown as Cache;
  const env = {CONTENT_BUCKET: bucket, ASSETS: {fetch: async () => new Response('app')}};
  const request = async (path: string, init?: RequestInit) => {
    const pending: Promise<unknown>[] = [];
    const response = await handleRequest(new Request('https://example.test' + path, init), env, cache, p => {pending.push(p);});
    await Promise.all(pending); return response;
  };
  return {request, reads};
}
describe('hosted content Worker', () => {
  it('keeps catalog uncached and returns true content errors', async () => {
    const {request, reads} = fixture();
    expect((await request('/content/catalog.json')).headers.get('Cache-Control')).toBe('no-store');
    await request('/content/catalog.json');
    expect(reads).toHaveLength(2);
    expect((await request('/content/packages/routes/island/v1/missing.png')).status).toBe(404);
    expect((await request('/content/routes/island/manifest.json')).status).toBe(404);
    expect((await request('/content/packages/routes/island/v1/../secret')).status).toBe(404);
  });
  it('caches complete versions, handles HEAD, ETag and ranges', async () => {
    const {request, reads} = fixture(), path = '/content/packages/routes/island/v1/manifest.json';
    const first = await request(path); expect(await first.text()).toBe('{"route":true}');
    const second = await request(path); expect(await second.text()).toBe('{"route":true}');
    expect(reads).toHaveLength(1);
    expect((await request(path, {method: 'HEAD'})).status).toBe(200);
    expect((await request(path, {headers: {'If-None-Match': '"etag-content/packages/routes/island/v1/manifest.json"'}})).status).toBe(304);
    const part = await request(path, {headers: {Range: 'bytes=0-3'}});
    expect(part.status).toBe(206); expect(await part.text()).toBe('{"ro');
    expect((await request(path, {headers: {Range: 'bytes=999-'}})).status).toBe(416);
    expect(reads).toHaveLength(2);
    expect((await request(path, {method: 'POST'})).status).toBe(405);
  });
});
