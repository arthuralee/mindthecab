# NYC F / R46 standalone art preview

This tool reviews saved material candidates on authored test geometry. It is separate from the game entry points and content catalog. It does not import the F route, simulate an R46, supply live instruments, or claim concept-image fidelity. The cab is an early dimensional blockout; the station is conceptual geometry.

## Run

From the repository root:

```sh
node tools/nyc-study/build.mjs
```

Required ignored assets live in `reference-content/remaster/candidates/nyc-f-r46-study-v1/materials/`: `ceramic-tile-v1.png`, `platform-concrete-v1.png` and eight data maps in `surface-v2/`. The builder fails if a required asset is missing. It never generates images. It bundles the isolated preview into `public/content/nyc-art-preview/` and, when `dist` exists, copies only that independent directory to the existing production preview. It never rebuilds the game, changes the catalog, or alters playable manifests.

Open <http://127.0.0.1:4173/content/nyc-art-preview/index.html> with the existing preview server running. For Vite development, use the same path on the development server.

## Review

- Toggle **Daylight / Underground** at the same position. **Sky detail** independently compares the daylight sky with the old flat background; it is disabled underground.
- Toggle **Surface pass** for matched baseline/refined materials, hardware and lighting; this is not an original-route comparison. The original color images remain present in both modes.
- **Platform close-up** starts a 16-meter inspection at 1 m/s. Detailed geometry covers the first 18 meters; shared surface materials repeat farther.
- Toggle **Cab blockout** to inspect forward visibility and approximate proportions. All instruments are static.
- **Play camera** traverses the selected inspection range and stops. The forward/cab view retains 90 meters at 5 m/s. The slider pauses and repositions the camera; **Reset** returns to zero. This is inspection movement, not train physics.
- **Save frame** exports the current rendered canvas. Backgrounding the page stops movement.

The two saved generated color images are 1254 × 1254. Tile coverage is nominally 1.2 × 1.2 m with eight tiles per axis; concrete coverage is 2 × 2 m. Exact dimensions, hashes, prompts and approval distinctions are in the candidate directory. Surface Study 02 adds eight mathematically authored 1024 × 1024 normal/ORM maps for tile, concrete, paint and sleeper timber. They are designed relief and roughness fields, not detail recovered from color images or measured scans. Original color files remain unchanged. No source replacements, train audio or operation changes are included.

`node tools/remaster/author-material-maps.mjs` is the separate explicit authoring operation for these periodic data maps. It writes saved candidate PNGs and provenance. Normal packaging does not call it. The generated photographic color images are never recreated by this tool.

## Surface Study 02 — verified candidate, 24 October 2026

The surface pass adds recessed grout and concrete pores through normal maps, spatially varying roughness, bevelled column flanges and slab edges, 8 mm slab joints, rivets/anchor bolts, rail seats/fasteners and instanced ballast stones. A local platform light casts shadows; screen-space ambient occlusion adds contact shading. Paint relief was reduced after visual inspection; ceiling steel retains its simpler treatment. Render resolution now stays at or above CSS resolution, with at most 1.5× supersampling and two-sample post-process antialiasing, instead of downsampling the preview.

Baseline/refined toggles preserve the camera and color textures. Repeated toggles, cab/close-up transitions, reset, daylight/underground rendering and 16 m automatic inspection stops were checked in the in-app browser. Final matched underground canvas captures are saved at `reference-content/evidence/nyc-art-preview/surface-v2/{before-final,after-final}.png`; earlier unbatched captures are retained beside them. Static detailed parts are merged by material and visibility root to reduce draw calls. The final warning/error log was empty when inspected. The screenshots are actual renderer output, not generated concepts.

Standalone strict TypeScript and packaging checks passed. All eight normal/ORM PNGs were decoded and checked for dimensions, opaque alpha and source hashes; tangent normal lengths were within 0.005 of unity after 8-bit quantization. Every delivered file matched its manifest and the production-preview copy. The twelve-file raw package is about 16.3 MB. Eight additional RGBA data-map base levels cost 32 MiB before mipmaps; both generated color base levels add about 12 MiB. Shadow maps, render targets, geometry and driver copies are additional and unmeasured.

With a 1280 × 720 CSS viewport, final frame captures are 1920 × 1080. The initial unbatched pass showed approximately 16–19 ms underground and 35 ms daylight rolling frame p95. After merging static parts, inspected warm values were approximately 12–14 ms in both modes. These are informal preview observations under changing desktop load, not a controlled speedup measurement or full-game performance acceptance result. Initial shader compilation and first lighting-mode changes can temporarily show incomplete rendering; steady-state inspection must wait for compilation. No production streaming budget is claimed.

Limitations: normal-map grout follows an authored regular grid and only approximately aligns to the generated color image; the surface properties are artistic approximations. Contact occlusion is screen-space and cannot replace complete lighting. Hardware dimensions and construction details are conceptual. Shared material improvements extend beyond the bounded geometry sample. The cab remains a blockout, and the F route/R46 remain outside this tool's compatibility scope. This candidate awaits the user's visual review.

## Initial preview verification — 24 October 2026 (historical)

- Standalone strict TypeScript check passed:
  `./node_modules/.bin/tsc --noEmit --strict --skipLibCheck --target ES2022 --module ESNext --moduleResolution Bundler --lib ES2022,DOM tools/nyc-study/preview.ts`
- Builder completed; manifest records every delivered file size and SHA-256. Normal build consumes existing material bytes without generation.
- In-app browser at 1280 × 720: both lighting modes, tile-detail and cab visibility toggles, automatic stopping at 90 m in both environments, reset, and frame export exercised. Generated texture repetition and cab geometry reviewed visually. The first pass exposed clipped instruments and disconnected roof supports; both were corrected.
- Browser warning/error log was empty at final inspection. A final underground frame is retained under `reference-content/evidence/nyc-art-preview/underground-0m.png`.
- The displayed rolling frame p95 was approximately 9–18 ms after startup during the inspected sessions. This is an informal preview observation, not the game's benchmark protocol or an accepted milestone budget. Initial compilation was slower and is hidden behind the loading message.
- The two texture base levels require 12,580,128 bytes in RGBA, excluding mipmaps, shadow maps, other textures, driver copies and model resources. The raw preview bundle and assets total about 12.8 MB; this tool is not a production-optimized package.

The browser preview is substantially simpler than the approved generated concepts. It establishes material and geometry inspection only. Further work requires proper F CSV dependency support, R46 train/panel/plugin compatibility, source-bound remaster mappings, detailed cab/scenery modeling and a real matched driving/audio review. Do not expose this preview as a validated library service.

## Daylight sky follow-up — 24 October 2026

`daylightSky.ts` authors a static sky dome with a blue zenith, pale hazy horizon, soft broken clouds and sun glow aligned to the scene directional light. Continuous angular 3D noise avoids longitude seams; the dome follows camera translation without apparent movement. This is original procedural shader code, with no external photography or generated bitmap. It is a backdrop, not measured atmospheric scattering, image-based lighting or a weather simulation. The surrounding city remains absent from the conceptual test scene.

The independent Sky detail toggle preserves lighting, materials and camera for comparison. The sky is hidden underground. Matching 1920 × 1080 canvas frames are saved under `reference-content/evidence/nyc-art-preview/sky-v1/{before,after}.png`. After SHA-256: `099e8f953fa70eef7a35b1e91f2aa2ebce0530cc4c43dc741977f23527db62f6`; before: `f3a0c6776fc5c71bc1ef4cf55f2c84d9e775ed3b410b02acd3dffdec9d2cb628`. The saved sky review record preserves the bundle hash and candidate status separately from the approved surface pass.

Verified: strict standalone TypeScript, all twelve package hashes and matching public/dist copies, sky comparison, 16 m camera traversal/stop, reset and underground isolation. Browser warning/error log was empty. Warm daylight rolling frame p95 was approximately 15–16 ms at the existing viewport; this is informal observation, not a controlled benchmark. The sky adds one dome draw with five noise octaves per visible fragment, no texture memory/download, and about 2.7 KB to the raw package (now 16,295,597 bytes). The sky candidate awaits user visual review.
