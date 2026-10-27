/** Serve a saved content tree over the ordinary local game. Never builds or activates content. */
import { createServer } from 'vite';
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const mime: Record<string, string> = {
  '.json': 'application/json', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wav': 'audio/wav',
  '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.md': 'text/plain; charset=utf-8',
};

/** Partial overlays fall through to live content; a complete stage supplies its own catalog. */
export function previewFile(root: string, requestUrl: string): string | undefined {
  let url: string;
  try { url = decodeURIComponent(requestUrl.split('?')[0]); } catch { return; }
  if (!url.startsWith('/content/') || /[\\\x00]/.test(url)) return;
  const file = path.resolve(root, '.' + url);
  if (!file.startsWith(path.join(root, 'content') + path.sep) || !existsSync(file) || !statSync(file).isFile()) return;
  // Stages intentionally symlink unchanged owners. Restrict the URL to content/;
  // the caller-selected, trusted stage controls those owner links.
  return file;
}

export async function startContentPreview(directory: string, port = 4192) {
  const root = realpathSync(directory);
  if (!existsSync(path.join(root, 'content'))) throw Error('Pass a saved public root containing content/');
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid preview port');
  const server = await createServer({
    configFile: path.resolve('vite.config.ts'),
    plugins: [{ name: 'saved-content-overlay', configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const file = previewFile(root, request.url ?? '/');
        if (!file) return next();
        response.setHeader('Content-Type', mime[path.extname(file)] ?? 'application/octet-stream');
        response.setHeader('Cache-Control', 'no-store');
        response.end(readFileSync(file));
      });
    } }],
    server: { host: '127.0.0.1', port, strictPort: true, hmr: false,
      watch: { ignored: ['**/reference-content/**', '**/public/content/**'] } },
  });
  await server.listen();
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const [directory, port = '4192'] = process.argv.slice(2);
  if (!directory || directory === '--help') {
    console.log('Usage: node --import tsx tools/content/preview.ts <saved-public-root> [port]');
    if (!directory) process.exitCode = 1;
  } else {
    await startContentPreview(directory, Number(port));
    console.log(JSON.stringify({ pid: process.pid, overlay: path.resolve(directory), url: `http://127.0.0.1:${port}/` }));
  }
}
