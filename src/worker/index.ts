interface R2ObjectBody { body: ReadableStream; size: number; etag: string; httpMetadata?: {contentType?: string; contentEncoding?: string}; }
interface R2Object { size: number; etag: string; httpMetadata?: {contentType?: string; contentEncoding?: string}; }
interface R2Bucket { get(key: string, options?: {range?: {offset: number; length?: number}}): Promise<R2ObjectBody | null>; head(key: string): Promise<R2Object | null>; }
interface Env { CONTENT_BUCKET: R2Bucket; ASSETS: {fetch(request: Request): Promise<Response>}; }

const packagePath = /^\/content\/packages\/(routes|trains)\/([a-z0-9][a-z0-9-]*)\/([a-z0-9][a-z0-9-]*)\/(.+)$/;
const safeTail = (tail: string) => tail.split('/').every(part => part && part !== '.' && part !== '..' && /^[a-zA-Z0-9_.-]+$/.test(part));
const mime = (key: string) => key.endsWith('.json') || key.endsWith('.gltf') ? 'application/json; charset=utf-8' : key.endsWith('.png') ? 'image/png' : key.endsWith('.jpg') || key.endsWith('.jpeg') ? 'image/jpeg' : key.endsWith('.webp') ? 'image/webp' : key.endsWith('.ogg') ? 'audio/ogg' : key.endsWith('.wav') ? 'audio/wav' : key.endsWith('.bin') ? 'application/octet-stream' : 'application/octet-stream';
function accessAllowed(_request: Request): boolean { return true; } // Entitlement check belongs here, before cache lookup.
function responseHeaders(object: R2Object, key: string, encoding?: string): Headers {
  const headers = new Headers({
    'Content-Type': object.httpMetadata?.contentType ?? mime(key),
    'Cache-Control': 'private, no-cache',
    'ETag': `"${object.etag}"`,
    'Accept-Ranges': 'bytes',
    'Vary': 'Accept-Encoding',
  });
  if (encoding) headers.set('Content-Encoding', encoding);
  return headers;
}
function matchingEtags(header: string | null, etag: string): boolean {
  return !!header && (header === '*' || header.split(',').some(tag => tag.trim().replace(/^W\//, '') === etag));
}
function accepts(header: string | null, name: string): boolean {
  if (!header) return name === 'identity';
  const entries = header.split(',').map(part => part.trim().split(';'));
  const value = entries.find(parts => parts[0]?.trim().toLowerCase() === name) ?? entries.find(parts => parts[0]?.trim() === '*');
  return value ? Number(value.find(part => part.trim().startsWith('q='))?.trim().slice(2) ?? '1') > 0 : name === 'identity';
}
function parseRange(header: string, size: number): {offset: number; length: number} | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2])) return null;
  let start: number, end: number;
  if (!match[1]) { const suffix = Number(match[2]); if (!Number.isSafeInteger(suffix) || suffix <= 0) return null; start = Math.max(0, size - suffix); end = size - 1; }
  else { start = Number(match[1]); end = match[2] ? Number(match[2]) : size - 1; }
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= size || end < start) return null;
  return {offset: start, length: Math.min(end, size - 1) - start + 1};
}
export async function handleRequest(request: Request, env: Env, edgeCache: Cache, waitUntil: (promise: Promise<unknown>) => void = () => {}): Promise<Response> {
  const url = new URL(request.url), path = url.pathname;
  if (!path.startsWith('/content/')) return env.ASSETS.fetch(request);
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', {status: 405, headers: {'Allow': 'GET, HEAD', 'Cache-Control': 'no-store'}});
  if (!accessAllowed(request)) return new Response('Forbidden', {status: 403, headers: {'Cache-Control': 'no-store'}});
  if (url.search || /%|\\|\/\//.test(path)) return new Response('Invalid content path', {status: 400, headers: {'Cache-Control': 'no-store'}});
  const catalog = path === '/content/catalog.json';
  const match = packagePath.exec(path);
  if (!catalog && (!match || !safeTail(match[4]) || path.endsWith('.br'))) return new Response('Invalid content path', {status: 404, headers: {'Cache-Control': 'no-store'}});
  const key = path.slice(1);
  // Catalog is always fetched fresh. Package sidecars are optional; old uploads remain readable.
  let rangeHeader = request.method === 'GET' ? request.headers.get('Range') : null;
  const acceptEncoding = request.headers.get('Accept-Encoding');
  const wantsBrotli = !catalog && !rangeHeader && accepts(acceptEncoding, 'br') && /\.(json|gltf)$/.test(path);
  let encoding: string | undefined;
  let cacheKey = new Request(`${url.origin}${path}`);
  if (!catalog && !rangeHeader) {
    const brKey = new Request(`${url.origin}${path}?encoding=br`);
    const encoded = wantsBrotli ? await edgeCache.match(brKey) : null;
    if (encoded) {
      const headers = new Headers(encoded.headers); headers.set('Cache-Control', 'private, no-cache');
      if (matchingEtags(request.headers.get('If-None-Match'), headers.get('ETag') ?? '')) return new Response(null, {status: 304, headers});
      return request.method === 'HEAD' ? new Response(null, {status: 200, headers}) : new Response(encoded.body, {status: 200, headers, encodeBody: 'manual'} as ResponseInit);
    }
    if (!wantsBrotli && accepts(acceptEncoding, 'identity')) {
      const cached = await edgeCache.match(cacheKey);
      if (cached) {
      const headers = new Headers(cached.headers); headers.set('Cache-Control', 'private, no-cache');
      if (matchingEtags(request.headers.get('If-None-Match'), headers.get('ETag') ?? '')) return new Response(null, {status: 304, headers});
      return request.method === 'HEAD' ? new Response(null, {status: 200, headers}) : new Response(cached.body, {status: 200, headers});
      }
    }
  }
  const sidecar = wantsBrotli ? await env.CONTENT_BUCKET.head(`${key}.br`) : null;
  if (sidecar) {encoding = 'br'; cacheKey = new Request(`${url.origin}${path}?encoding=br`);}
  if (!sidecar && !accepts(acceptEncoding, 'identity')) return new Response('Not acceptable', {status: 406, headers: {'Cache-Control': 'no-store'}});
  if (!sidecar && wantsBrotli && !rangeHeader && !catalog) {
    const cached = await edgeCache.match(cacheKey);
    if (cached) {
      const headers = new Headers(cached.headers); headers.set('Cache-Control', 'private, no-cache');
      if (matchingEtags(request.headers.get('If-None-Match'), headers.get('ETag') ?? '')) return new Response(null, {status: 304, headers});
      return request.method === 'HEAD' ? new Response(null, {status: 200, headers}) : new Response(cached.body, {status: 200, headers});
    }
  }
  const objectKey = sidecar ? `${key}.br` : key;
  const object = request.method === 'HEAD' || rangeHeader ? await env.CONTENT_BUCKET.head(objectKey) : null;
  if ((request.method === 'HEAD' || rangeHeader) && !object) return new Response('Content not found', {status: 404, headers: {'Cache-Control': 'no-store'}});
  if (object && matchingEtags(request.headers.get('If-None-Match'), `"${object.etag}"`)) {
    const headers = responseHeaders(object, key, encoding); if (catalog) headers.set('Cache-Control', 'no-store');
    return new Response(null, {status: 304, headers});
  }
  if (rangeHeader && request.headers.has('If-Range') && request.headers.get('If-Range') !== `"${object!.etag}"`) rangeHeader = null;
  const range = rangeHeader ? parseRange(rangeHeader, object!.size) : null;
  if (rangeHeader && !range) { const headers = responseHeaders(object!, key); headers.set('Content-Range', `bytes */${object!.size}`); return new Response(null, {status: 416, headers}); }
  if (request.method === 'HEAD') {
    const headers = responseHeaders(object!, key, encoding);
    if (catalog) headers.set('Cache-Control', 'no-store');
    if (matchingEtags(request.headers.get('If-None-Match'), headers.get('ETag')!)) return new Response(null, {status: 304, headers});
    headers.set('Content-Length', String(range?.length ?? object!.size));
    if (range) headers.set('Content-Range', `bytes ${range.offset}-${range.offset + range.length - 1}/${object!.size}`);
    return new Response(null, {status: range ? 206 : 200, headers});
  }
  const data = await env.CONTENT_BUCKET.get(objectKey, range ? {range} : undefined);
  if (!data) return new Response('Content not found', {status: 404, headers: {'Cache-Control': 'no-store'}});
  const headers = responseHeaders(data, key, encoding);
  if (catalog) headers.set('Cache-Control', 'no-store');
  if (matchingEtags(request.headers.get('If-None-Match'), headers.get('ETag')!)) { await data.body.cancel(); return new Response(null, {status: 304, headers}); }
  if (range) { headers.set('Content-Range', `bytes ${range.offset}-${range.offset + range.length - 1}/${data.size}`); headers.set('Content-Length', String(range.length)); }
  else headers.set('Content-Length', String(data.size));
  const response = new Response(data.body, {status: range ? 206 : 200, headers, encodeBody: encoding ? 'manual' : 'automatic'} as ResponseInit);
  if (!catalog && !range) {
    const [edgeBody, clientBody] = response.body!.tee();
    const edge = new Response(edgeBody, {headers: new Headers(response.headers), encodeBody: encoding ? 'manual' : 'automatic'} as ResponseInit);
    edge.headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    const client = new Response(clientBody, {headers, encodeBody: encoding ? 'manual' : 'automatic'} as ResponseInit);
    // Cache API is local to the data center. Never cache catalog, errors or partial bodies.
    waitUntil(edgeCache.put(cacheKey, edge).catch(() => {}));
    return client;
  }
  return response;
}
export default { fetch(request: Request, env: Env, context: {waitUntil(promise: Promise<unknown>): void}) {
  return handleRequest(request, env, (globalThis as typeof globalThis & {caches: {default: Cache}}).caches.default, promise => context.waitUntil(promise));
} };
