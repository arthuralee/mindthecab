# F line performance investigation

27 October 2026. Arthur reported mostly constant low frame rate near West 4th on mindthecab and requested the in-app browser for investigation.

## Finding

The local retained F/R46 package reproduces low frame rate at West 4th with all scenery already loaded. The dominant measured work is Babylon scene-object evaluation, followed by drawing. The package creates many separate meshes from small glTF primitives. Streaming and the cab did not account for the observed steady slowdown.

The foreground in-app browser used the normal route inspector at 21,693 m, service `bulk-route-0fad1a8e1eeb3865-train-r46-2014-8-car-route-remastered`, with a 1024×768 canvas. Ten-second samples have no pending assets and zero load/place/remove operations.

| Measurement | Cab visible | Cab hidden |
| --- | ---: | ---: |
| FPS | 21.99 | 20.94 |
| Median frame interval | 44.2 ms | 45.3 ms |
| 95th percentile frame interval | 59.0 ms | 64.4 ms |
| Synchronous render work per frame | 43.07 ms | 45.41 ms |
| Active-mesh evaluation per frame | 29.63 ms | 30.94 ms |
| Drawing/submission per frame | 12.95 ms | 13.97 ms |
| Scenery-window update per frame | 0.100 ms | 0.109 ms |
| Draw calls per frame | 1,502 | 1,502 |

Both samples have 30,177 scene meshes, 9,394 active meshes, 384,336 active indices, 1,130 resident placements and 178 loaded assets. The cab is a canvas overlay in this configuration. The difference between the two samples is within run-to-run variation; hiding it does not produce a useful improvement. Earlier independent samples were 20.43 and 20.88 FPS.

These are local measurements, not a production-browser or user-device benchmark. The corresponding live-site inspector view also reached Ready and was visually checked in the in-app browser; it was not timed. The inspector pauses simulation and audio, so it isolates a rendering problem without excluding additional costs during a real drive. Babylon CPU timers do not measure GPU execution. The user's laptop/browser specification was not supplied.

## Source of the object count and next optimization

`src/import/gltf.ts` groups faces by material within each legacy mesh, then exports all groups as primitives in a single glTF mesh. Repeated material groups across legacy meshes remain separate primitives. `loadGltfContainer` loads those standard assets; `createImportedWorld` instantiates the resulting primitive meshes at each placement. Static world matrices are already frozen. Babylon still evaluates those individual meshes each frame.

The saved package audit finds 29,046 primitive instances in the exact West 4th resident window. Grouping by material, primitive mode and attribute layout within each existing glTF mesh gives an estimated 6,495 groups when alpha-blended/glow primitives are kept separate. This is about 78% fewer primitive instances, before template/container overhead. For example, a 90-primitive asset is placed 37 times in this window, contributing 3,330 primitive instances; it has only 12 material/layout groups. Broadway-Lafayette's resident window is larger still: 51,800 primitive instances.

Prioritize offline consolidation of compatible opaque/masked primitives within each original glTF mesh. Preserve the triangle data, indices, normals, UVs, materials, node transforms, independently moving doors and bound signal states. Preserve transparent/glow sorting and attenuation. Reuse offline glTF accessor helpers rather than add route-specific runtime logic. Saved remaster publishers must consume the optimized, source-pinned candidate instead of silently rebuilding old fragmented assets.

The counts are an opportunity estimate; no optimized package was authored, visually approved, activated or published in this investigation. A candidate must be benchmarked in the same foreground view and along a real drive before claiming a speedup. Lower resolution alone does not address the measured scene-evaluation cost.

## Retained diagnostics and verification

The internal route inspector now offers **Measure performance**, a ten-second foreground sample with frame percentiles, averaged mesh-evaluation/drawing timings, draw calls, scene counts and phase deltas. Instrumentation exists only during an explicit sample; ordinary player sessions do not enable it. The normal player and content identity rules are unchanged.

Private/local evidence is under ignored `test-results/f-performance-investigation/`: paired browser samples, final opt-in diagnostic verification (21.18 FPS), local/production screenshots and the material-group audit. The fixture browser evidence is `test-results/content-service-ucwFQr/`; its screenshots were inspected. The private preview server and temporary in-app tabs were closed after review.

Verification: typecheck passed, four focused test files passed (14 tests), `npm run test:fixture` passed (two fixture tests plus browser loading/driving/door/horn/pause/station/tunnel checks), and `npm run build:hosted` passed. The fixture browser used installed Chrome via `BROWSER_EXECUTABLE` because the pinned headless-shell executable was absent. Vite retains its existing large-chunk warning. Other agents' audio/content changes in the shared checkout were left untouched. No production deployment occurred.
