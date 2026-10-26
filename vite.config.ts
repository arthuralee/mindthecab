import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';
import { compressedContent } from './src/server/contentCompression';
export default defineConfig({
    // Optimize the engine and its plugins together before lazy game/remaster imports run.
    optimizeDeps: { include: ['@babylonjs/core', '@babylonjs/loaders/glTF', '@babylonjs/serializers/glTF'] },
    resolve: { dedupe: ['@babylonjs/core'] },
    // The hosted artifact contains application code only. Local dev/build still use public/content.
    publicDir: process.env.MTR_HOSTED_BUILD === '1' ? false : 'public',
    plugins: [{
        name: 'immutable-content-http-compression',
        configureServer(server) { server.middlewares.use(compressedContent(server.config.publicDir || 'public')); },
        configurePreviewServer(server) { server.middlewares.use(compressedContent(resolve(server.config.root, server.config.build.outDir))); },
    }],
    test: { include: ['tests/**/*.test.ts'] },
});
