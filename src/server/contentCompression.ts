import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import type { Connect } from 'vite';
const compress = promisify(gzip);
export function acceptsGzip(header: string | undefined): boolean {
    const entries = (header ?? '').toLowerCase().split(',').map(value => {
        const [encoding, ...parameters] = value.trim().split(';');
        const quality = parameters.find(parameter => parameter.trim().startsWith('q='));
        return { encoding, quality: quality ? Number(quality.trim().slice(2)) : 1 };
    });
    const entry = entries.find(entry => entry.encoding === 'gzip') ?? entries.find(entry => entry.encoding === '*');
    return !!entry && Number.isFinite(entry.quality) && entry.quality > 0 && entry.quality <= 1;
}
/** HTTP representation only: decoded bytes and manifest digests stay unchanged. */
export function compressedContent(root: string): Connect.NextHandleFunction {
    const directory = resolve(root);
    const cache = new Map<string, { promise: Promise<Buffer>; size: number }>();
    let cachedBytes = 0;
    function trim() {
        while (cache.size > 64 || cachedBytes > 32 * 1024 ** 2) {
            const oldest = cache.keys().next().value!;
            cachedBytes -= cache.get(oldest)!.size;
            cache.delete(oldest);
        }
    }
    return (request, response, next) => {
        if (!['GET', 'HEAD'].includes(request.method ?? '')) return next();
        let pathname: string, path: string;
        try {
            pathname = new URL(request.url ?? '/', 'http://localhost').pathname;
            if (!/^\/content\/remastered\/[a-f0-9]+\/.+\.(bin|wav|json|gltf)$/.test(pathname)) return next();
            path = resolve(directory, `.${decodeURIComponent(pathname)}`);
        } catch { return next(); }
        if (!path.startsWith(directory + sep)) return next();
        const vary = String(response.getHeader('Vary') ?? '').split(',').map(value => value.trim()).filter(Boolean);
        response.setHeader('Vary', [...new Set([...vary, 'Accept-Encoding'])].join(', '));
        if (request.headers.range || !acceptsGzip(request.headers['accept-encoding'])) return next();
        let entry = cache.get(path);
        if (entry) { cache.delete(path); cache.set(path, entry); }
        else {
            const created = { promise: null as unknown as Promise<Buffer>, size: 0 };
            created.promise = readFile(path).then(bytes => compress(bytes)).then(bytes => {
                if (cache.get(path) === created) { created.size = bytes.length; cachedBytes += bytes.length; trim(); }
                return bytes;
            }).catch(error => { if (cache.get(path) === created) cache.delete(path); throw error; });
            entry = created; cache.set(path, entry); trim();
        }
        void entry.promise.then(bytes => {
            response.setHeader('Content-Encoding', 'gzip');
            response.setHeader('Content-Type', pathname.endsWith('.gltf') ? 'model/gltf+json' : pathname.endsWith('.json') ? 'application/json' : pathname.endsWith('.wav') ? 'audio/wav' : 'application/octet-stream');
            response.setHeader('Content-Length', bytes.length);
            response.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
            response.statusCode = 200;
            response.end(request.method === 'HEAD' ? undefined : bytes);
        }).catch(() => next());
    };
}
