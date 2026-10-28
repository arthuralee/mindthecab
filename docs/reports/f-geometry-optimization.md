# F geometry optimization and matched browser test

27 October 2026. Arthur authorized implementing the geometry optimization and requested a before/after test around West 4th in the in-app browser. This follows the [initial investigation](f-line-performance.md).

## Measured result

The same in-app browser tab, service, 21,693 m camera position, cab/HUD and 1280×720 canvas were used for two baseline and three optimized ten-second foreground samples. All five samples report scenery ready, zero pending assets and no load/place/remove work. Medians across the saved samples:

| Metric | Baseline | Optimized |
| --- | ---: | ---: |
| FPS | 27.26 | 84.42 |
| Median frame interval | 35.9 ms | 11.6 ms |
| 95th-percentile frame interval | 41.85 ms | 13.90 ms |
| Active-mesh evaluation | 24.25 ms/frame | 6.76 ms/frame |
| Drawing/submission | 10.53 ms/frame | 3.08 ms/frame |
| Draw calls/frame | 1,552 | 346 |
| Scene meshes | 30,177 | 7,644 |
| Active meshes | 9,483 | 2,100 |
| Active indices | 386,406 | 424,854 |

That is **3.10× the FPS**, a **66.8% lower 95th-percentile frame interval** and **77.7% fewer draw calls**. Baseline samples were 25.90/28.62 FPS; optimized samples were 84.42/82.35/96.34 FPS. There is ordinary run-to-run variation; these local figures are not a guarantee for another laptop. The earlier investigation's 1024×768 sample is deliberately excluded from this comparison.

Both packages retain 1,130 resident placements and 178 resident assets at this view. More indices pass frustum culling after consolidation because each combined primitive has a larger bounding volume; triangles were not added or removed by the optimization. The observed reduction in CPU/object work outweighs that extra draw coverage here. Other stations and hardware may have different tradeoffs.

The optimized route inspector was also scanned at 25 m/s from approximately 21,693 m to 22,209 m. It reached Ready beyond West 4th with no browser warnings/errors. In the normal player, native in-app input started the service, jumped to West 4th, completed dwell, closed doors, released the brakes and applied P2. The captured live report at 22,249.86 m shows 9.99 m/s (36.0 km/h), 4,518 moving-frame samples, a moving p95 of 18.3 ms, ready scenery and empty runtime, scenery and audio error lists. This is bounded driving evidence, not a full-route operational/listening acceptance test. The ordinary player's different viewport and moving workload are not included in the matched stationary FPS ratio. Initial synthetic DOM clicks left audio resume pending; retrying through the native Start control and then the station list succeeded.

Matching screenshots were inspected. A scenery-only 580×200-pixel crop of the matched 1280×720 captures has mean maximum-channel difference 0.52/255; small raster differences remain, so screenshots are not claimed to be pixel-identical. The independent indexed-attribute verification described below establishes the lossless geometry claim.

## Implementation and preservation

`tools/content/gltf-batching.ts` merges compatible opaque/masked triangle primitives only within an existing glTF mesh and identical material/attribute layout. It copies raw attribute bytes, rebases indices without changing triangle winding, recomputes bounds and compacts referenced geometry into one hash-named buffer. Materials, scene/node definitions, transforms and names remain unchanged. Transparent/additive/glow primitives stay separate. Unsupported animation, skin, morph, sparse/compressed and accessor-extension layouts are kept unchanged, with no approximation or runtime branch.

Every changed asset is independently checked by hashing its indexed position, UV, normal and other vertex-attribute byte streams per mesh/material before and after batching. Tests additionally load the optimized result through the real Babylon glTF loader and verify a named door still moves independently when a multi-primitive transform becomes a single mesh.

`tools/content/geometry-delivery.ts` consumes hash-pinned packages into a new, complete public root, recursively updates dependent runtime JSON hashes/URLs and retains exact review evidence. It rejects existing/in-place destinations, unsafe/symlink dependencies, corrupt pins and concurrent source edits. Unselected owners and catalog bytes are copied unchanged. The pinned `GEOMETRY-DELIVERY.json` records source/output identities and counts, and is referenced by every variant so ordinary family pruning keeps it. Existing evidence remains intact. Already-batched input is idempotent; identical input builds are deterministic. See the [command guide](../../tools/content/geometry-delivery.md).

For the selected F owner, **1,302 changed assets** have **48,276 → 9,709 primitives**, a 79.9% reduction across those assets. The complete copied library's pinned byte count fell from 1,044,786,265 to 1,001,144,180 (43,642,085 bytes saved). The complete package verifier passed: 112 launch choices, 16 owners, 43 variants and 10,638 pinned files. These counts describe this frozen local library, not expected future constants.

All 12 retained F variants and their 17,750 changed mesh bindings were compared: route operations, placements, geometry/track samples, signals, stops, announcements, asset IDs, dependency IDs and source paths/hashes are unchanged. Train owners, cab, handling and audio remain byte-exact. No files under `src/` were changed for this optimization. The existing read-only glTF accessor helper's parameter type was widened to accept readonly buffer arrays.

## Saved candidate and verification

Ignored evidence root: `test-results/f-geometry-optimization/`.

- `baseline/`: exact frozen master snapshot, catalog SHA-256 `6f89dbbc0589b69a9c4769145010de3ca4ecfdf07ffac7f00794a25abc930323`.
- `optimized/`: measured candidate, F owner build `3fc51498557a930377e1a9ca`.
- `delivery/`: final saved candidate, F owner build `0a6301f913d91fe490d2ada6`, with variant references to the optimization evidence for pruning safety. Its service documents and every pinned runtime file were checked against the measured candidate and match exactly; the owner metadata has the additional evidence links.
- `baseline-west4-{1,2}.json`, `optimized-west4-{1,2,3}.json`, `comparison.json`, `preservation.json`, `pixel-comparison.json`, matching screenshots, motion capture, and `optimized-driving-report.json` retain the measurements and checks.

Typecheck passed. The focused suite passed 20 tests in six files, including seven new batching/package tests. The broad suite finished with 548 passes and two failures: the existing LT1973 publisher test expects three inherited pairings but the current catalog supplies six; the existing R46 negative-path test exceeded its five-second limit under the broad run. R46 passed on isolated rerun; LT1973 reproduces its pairing-count assertion. No LT1973/R46 publisher or test code was changed here.

The original authored `public/` packages remain untouched. This is a saved, tested delivery candidate; it has not been activated locally or uploaded to mindthecab. For a later authorized upload, use this saved delivery root through the normal scoped hosting publisher's `--public-root` option; the final FLAC delivery and publication guards still apply. Future remaster/source changes require a fresh pinned geometry delivery build. Temporary preview servers and browser tabs are stopped after review; no one-off scripts are retained.

Follow-up: the [full-route rollout](f-geometry-route-rollout.md) combines this optimization with the reviewed FLAC delivery, covers all retained F variants and enables both transformations in normal future packaging. The original master/delivery boundary remains intact.
