# Island showcase: steady station lighting and cab readability

The subsequent [Central checkpoint](island-central-showcase.md) preserves this treatment and extends the same experimental owner to Central. Its newer manifest is the installed checkpoint.

Arthur's 8 November 2026 review identified an excessively dark cab and lights above the screen doors appearing to switch on sequentially. This content-only correction updates the existing experimental Lighting showcase. Its new appearance awaits user review; no production upload or `src/` changes occur.

## Findings and selected treatment

The showcase has no source route brightness events, so the cab inherited the ratio of local scenery ambient to the route's maximum ambient. Both the tunnel (`0.085 / 0.48`) and the specially baked Sheung Wan station (`0.16 / 0.48`) hit the generic **35% cab-brightness floor**. The station's intentionally low ambient was therefore dimming the cab as well. This was an artistic fallback, not a measured cab exposure.

The route now supplies 37 explicit cab-only brightness points: 60% in tunnels and 85% in stations, with 30 m transitions around station boundaries (bounded at the final route end). The existing distance interpolation and short temporal fade apply. Source-line zero identifies authored points. Scenery brightness, tone mapping, fog, geometry and the shared A246 remain unchanged; the correction does not brighten the tunnel to improve the cab.

The showcase's saved dynamic-fixture pool selected the eight nearest entries from 80 authored fixtures. It replaced entries abruptly as the camera advanced, causing a moving band of direct illumination and specular highlights. The selected candidate removes `lighting.fixtures` from this route's saved data. The station retains its offline diffuse-lighting bake, steady emissive lamp faces and saved station reflection cube. The moving eight-light contribution is absent; its extra sparkle on nearby metal/glass is deliberately removed along with the apparent switching. Unbaked continuation stations retain their existing ambient and three-light rig. This is a content choice for this baked scene, not a global change to the fixture renderer.

## Saved output and preservation

Parent candidate: `reference-content/remaster/candidates/island-showcase-tunnel-fade-v1/`, manifest SHA `87d1734feb76704d0e8d23b40c24c6a748d562563a98939058d2605cf9deaf01`. Selected candidate: `reference-content/remaster/candidates/island-showcase-steady-lighting-v1/`, manifest SHA **`626660a3e099a25a535d59d3078a0441d0c8feafa141addb1dfc75e0cb74a869`**. [Pinned settings and curve](../../tools/remaster/plans/island-showcase-steady-lighting.json) are saved through the [appearance layer](../../tools/remaster/README.md#saved-appearance-settings), not generated during publication.

All 266 asset pins and every service field except scenery/brightness are exact. Within scenery, removing the fixture declaration is the only change. Stops, doors, signals, scenario, train, recordings, all mesh/image bytes and continuation remain intact. The root catalog remains byte-identical, SHA `03b3183d117d38b1fd89340f5f3ca2394c53349a3b7b240ca28e28a2d2b98da0`. The independent pilot and accepted original are retained. New before/after settings and pending visual approval retain earlier evidence separately.

Guarded local staging/activation is `reference-content/remaster/studies/island-steady-lighting-2026-11-08/stage-v1/`. Its partial `original-public/content/` recovery tree holds the preceding showcase and catalog; it is not a playable library. Canonical verification passes with 235 launches, 41 owners, 123 variants and 39,229 pinned files.

## Verification and costs

Private evidence: `test-results/island-steady-lighting-2026-11-08/`. In-app matching views cover 317.5 m and 700 m with the cab; `candidate-station.png` checks the station without it. A 25 m/s scanner pass from 317.5 to 471.5 m crosses the door row and station exit, retaining Ready scenery and empty reported runtime warnings/errors (`motion-1/2.png`, `motion-state.txt`). The normal installed library selection reaches START with A246, and Play shows the cab in the siding (`installed-player-cab.png`). Its visible developer report confirms brightness/target `0.6`, source `route-brightness`, 37 points, an empty saved-fixture pool, and empty runtime/audio errors (`installed-runtime.json`). These are bounded visual/startup checks, not a whole-service driving or listening acceptance test.

Sequential foreground 1280×720 samples at 317.5 m, cab/HUD off:

| Version | FPS | p95 | Maximum | Draw calls | Active indices |
| --- | ---: | ---: | ---: | ---: | ---: |
| Previous eight-fixture showcase | 120.00 | 9.3 ms | 11.8 ms | 208 | 623,742 |
| Selected baked/reflection lighting | 120.00 | 9.3 ms | 12.5 ms | 208 | 623,742 |

The refresh-capped samples show no observed frame-time regression, not a proven GPU speedup. Average synchronous draw submission was 2.07 → 1.53 ms; eight active fixture lights are removed. No new passes, geometry or texture allocation are added. Mobile suitability and cold-network delivery remain unproven.

Eighteen focused publication, cab-brightness and scenery-lighting tests and typechecking pass. The new publication scope requires exact source/target brightness hashes and a valid curve; unscoped/stale brightness changes and operating drift remain rejected. The unrelated Settings browser-test edits remain untouched. No temporary authoring/capture scripts were retained. The isolated preview and its Vite cache are stopped; the user's normal server remains running.
