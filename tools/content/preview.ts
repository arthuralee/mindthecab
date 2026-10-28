/** Serve a saved content tree over the ordinary local game. Never builds or activates content. */
import { createServer } from 'vite';
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {contentTypeForPath} from '../../src/content/mediaTypes';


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

export async function startContentPreview(directory: string, port = 4192, options: { isolated?: boolean; cacheDirectory?: string } = {}) {
  const root = realpathSync(directory);
  if (!existsSync(path.join(root, 'content'))) throw Error('Pass a saved public root containing content/');
  if (options.isolated && !existsSync(path.join(root, 'content/catalog.json'))) throw Error('Isolated previews require a complete content catalog');
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw Error('Invalid preview port');
  const server = await createServer({
    configFile: path.resolve('vite.config.ts'),
    ...(options.cacheDirectory ? { cacheDir: path.resolve(options.cacheDirectory) } : {}),
    ...(options.isolated ? { publicDir: root } : {}),
    plugins: [{ name: 'saved-content-overlay', configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const file = previewFile(root, request.url ?? '/');
        if (!file) {
          if (options.isolated && request.url?.split('?')[0].startsWith('/content/')) {
            response.statusCode = 404;
            return response.end('Content is absent from the isolated library');
          }
          return next();
        }
        response.setHeader('Content-Type', contentTypeForPath(file));
        response.setHeader('Cache-Control', 'no-store');
        response.end(readFileSync(file));
      });
    } }],
    server: { host: '127.0.0.1', port: port || 4192, strictPort: port !== 0, hmr: false,
      watch: { ignored: ['**/reference-content/**', '**/public/content/**'] } },
  });
  await server.listen();
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const [directory, port = '4192', ...flags] = process.argv.slice(2);
  if (!directory || directory === '--help') {
    console.log('Usage: node --import tsx tools/content/preview.ts <saved-public-root> [port] [--isolated] [--cache-dir <directory>]');
    if (!directory) process.exitCode = 1;
  } else {
    const options:{isolated?:boolean;cacheDirectory?:string}={};
    for(let index=0;index<flags.length;index++){
      if(flags[index]==='--isolated')options.isolated=true;
      else if(flags[index]==='--cache-dir'&&flags[index+1]&&!flags[index+1].startsWith('--'))options.cacheDirectory=flags[++index];
      else throw Error('Unknown or incomplete preview option '+flags[index]);
    }
    const server = await startContentPreview(directory, Number(port), options);
    console.log(JSON.stringify({ pid: process.pid, overlay: path.resolve(directory), isolated: !!options.isolated, ...(options.cacheDirectory?{cacheDirectory:path.resolve(options.cacheDirectory)}:{}), url: server.resolvedUrls?.local[0] }));
    for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => { void server.close().then(() => process.exit()); });
  }
}
