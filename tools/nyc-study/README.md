# NYC F / R46 standalone art preview

This tool reviews saved material candidates on authored test geometry. It is separate from the game entry points and content catalog. It does not import the F route, simulate an R46, supply live instruments, or claim concept-image fidelity. The cab is an early dimensional blockout; the station is conceptual geometry.

## Run

From the repository root:

```sh
node tools/nyc-study/build.mjs
```

Required ignored assets live in `reference-content/remaster/candidates/nyc-f-r46-study-v1/materials/`: `ceramic-tile-v1.png` and `platform-concrete-v1.png`. The builder fails if either is missing. It never generates images. It bundles the isolated preview into `public/content/nyc-art-preview/` and, when `dist` exists, copies only that independent directory to the existing production preview. It never rebuilds the game, changes the catalog, or alters playable manifests.

Open <http://127.0.0.1:4173/content/nyc-art-preview/index.html> with the existing preview server running. For Vite development, use the same path on the development server.

## Review

- Toggle **Daylight / Underground** at the same position.
- Toggle **Tile detail** to compare generated ceramic with a flat surface; this is not an original-route comparison.
- Toggle **Cab blockout** to inspect forward visibility and approximate proportions. All instruments are static.
- **Play camera** traverses 90 meters at 5 m/s and stops. The slider pauses and repositions the camera; **Reset** returns to zero. This is inspection movement, not train physics.
- **Save frame** exports the current rendered canvas. Backgrounding the page stops movement.

Saved textures are independent base-color PNGs, each 1254 × 1254. Tile coverage is nominally 1.2 × 1.2 m with eight tiles per axis; concrete coverage is 2 × 2 m. Exact dimensions, hashes, prompts and approval distinctions are in the candidate directory. Material roughness/metalness and scene lighting are authored approximations, not scanned values. No inferred normal maps, source replacements, train audio or operation changes are included.

## Verification — 24 October 2026

- Standalone strict TypeScript check passed:
  `./node_modules/.bin/tsc --noEmit --strict --skipLibCheck --target ES2022 --module ESNext --moduleResolution Bundler --lib ES2022,DOM tools/nyc-study/preview.ts`
- Builder completed; manifest records every delivered file size and SHA-256. Normal build consumes existing material bytes without generation.
- In-app browser at 1280 × 720: both lighting modes, tile-detail and cab visibility toggles, automatic stopping at 90 m in both environments, reset, and frame export exercised. Generated texture repetition and cab geometry reviewed visually. The first pass exposed clipped instruments and disconnected roof supports; both were corrected.
- Browser warning/error log was empty at final inspection. A final underground frame is retained under `reference-content/evidence/nyc-art-preview/underground-0m.png`.
- The displayed rolling frame p95 was approximately 9–18 ms after startup during the inspected sessions. This is an informal preview observation, not the game's benchmark protocol or an accepted milestone budget. Initial compilation was slower and is hidden behind the loading message.
- The two texture base levels require 12,580,128 bytes in RGBA, excluding mipmaps, shadow maps, other textures, driver copies and model resources. The raw preview bundle and assets total about 12.8 MB; this tool is not a production-optimized package.

The browser preview is substantially simpler than the approved generated concepts. It establishes material and geometry inspection only. Further work requires proper F CSV dependency support, R46 train/panel/plugin compatibility, source-bound remaster mappings, detailed cab/scenery modeling and a real matched driving/audio review. Do not expose this preview as a validated library service.
