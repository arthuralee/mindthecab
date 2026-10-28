# Full F route geometry delivery rollout

Production follow-up: Arthur authorized the catalog update on 28 October 2026. The optimized F version is now live; see [publication and current live measurements](f-geometry-production-publication.md). The local-only statements below describe the rollout before that separate publication.

27 October 2026. Arthur requested applying the measured optimization throughout the F route, then noted that a parallel chat was uploading the approved WAV-to-FLAC migration. The geometry work therefore leaves the authoring masters and that frozen upload untouched. The normal delivery pipeline now produces native FLAC first, then the configured F geometry optimization. No application runtime or appearance mode was added.

## Full-route coverage

The geometry pass already processes the complete F owner, not a West 4th distance range. The rollout enables it by default for that owner in `content/geometry-delivery.json`, so all 12 retained variants receive it on subsequent normal content publications. Both starts, Local/Express patterns, announcement styles and 63rd/53rd Street routings remain present.

The saved combined build batches 1,302 assets from 48,276 to 9,709 primitives across the changed assets. All 12 variants have optimized placements in every 5 km source-content section from 0 through the final 55–60 km bucket: 144 of 144 sections, totaling 305,757 optimized placement instances across the variants. Each variant has approximately 25,000 optimized placement instances. This includes scenery outside the service's actual start/terminal positions; it is coverage of the complete supplied owner, not a claim of an extra passenger service beyond 179th Street.

Source data and recording checks verify:

- Every variant's placements, track geometry, signals, operating rules, stops and announcement bindings are unchanged.
- Stable asset IDs, dependencies and source paths/hashes remain unchanged.
- All 195 F FLAC files and their runtime audio records are byte-exact against the approved FLAC tree.
- The complete library's 535 FLAC files (123,674,781 bytes) also compare byte-for-byte with that reviewed tree.
- The other 15 owners and catalog bytes remain unchanged.
- Materials and indexed vertex attribute streams retain the preservation checks from the [optimizer implementation](f-geometry-optimization.md).

The complete combined local library verifies with 112 launches, 16 owners, 43 variants, 10,653 pinned files and 921,127,741 pinned bytes. F build ID is `432884df755c585737d9a745`. Local counts can change as independent content work continues.

## Browser review

Foreground in-app review reached exact requested camera positions with ready scenery at Stillwell (1,145 m), Smith-9th Sts (13,993 m), West 4th (21,693 m), Roosevelt Avenue (33,821 m), 179th Street (44,845 m), and Lexington Avenue on the retained 1991/53rd Street variant (26,366 m). Screenshots were inspected; no browser warnings/errors were reported. The station selector was used for the exact terminal position because closely spaced timeline markers can overlap.

The historical-routing view was also checked against its unoptimized approved-FLAC baseline. Its conspicuous blue platform panel is inherited source artwork, not introduced by batching. Existing source-art limitations are retained; this optimization does not remaster those textures.

Single ten-second samples in the combined package, all at 1280×720, with no pending assets and foreground throughout:

| Location | FPS | Frame p95 | Scene meshes |
| --- | ---: | ---: | ---: |
| Smith-9th Sts | 47.53 | 34.0 ms | 7,685 |
| West 4th | 76.20 | 30.9 ms | 7,644 |
| Roosevelt Avenue | 61.57 | 18.6 ms | 11,050 |

These are coverage samples taken while other work was active on the laptop. They are not matched before/after benchmarks for each station, and do not supersede the earlier controlled West 4th comparison of 27.3 → 84.4 FPS. The unchanged West 4th mesh count confirms the same optimization is present with FLAC. Static inspector timings exclude simulation and audio.

Normal combined-package play was checked separately with native Start input, station dwell, doors, brake release and P1 departure from Stillwell. The captured live report at 1,573.86 m shows 8.53 m/s, moving-frame p95 19.8 ms, ready scenery, and empty scenery/runtime/audio error lists. This is a bounded driving check, not full-route operational or listening acceptance. Its timing is outside the stationary table above.

## Integration, safety and saved output

`npm run build:delivery -- <source-public-root> <new-delivery-root> <audio-cache>` runs `tools/content/playable-delivery.ts`. It uses the existing pinned FLAC encoder/cache and geometry builder, verifies the final complete closure, checks original master/catalog snapshots and removes its private intermediate tree. Existing/in-place destinations and output/cache overlap are rejected. Route selection lives in the offline policy, not application code. Already delivered content is idempotent.

The normal hosting publisher uses this same finalization step after reconciliation and retirement pruning, preserving its original source-manifest and catalog guards. Its dry-run output reports both transformations. Thus a later F publication cannot silently restore the unoptimized geometry. Owners absent from a scoped publication are unaffected. The generic verifier and family pruner now recognize the geometry report pointer, alongside the audio report pointer.

The parallel FLAC uploader had already loaded its code and frozen packages; no shared masters, upload files, remote catalog or R2 objects were changed by this work. Its separate chat reported a successful FLAC catalog switch. The geometry package is prepared separately; this rollout does not claim that its geometry version has been uploaded to production.

Saved evidence and complete combined trees are under `reference-content/geometry-delivery/f-line-rollout-2026-10-27/`: `coverage.json`, `distance-coverage.json`, browser samples/screenshots, `review/` and the normal pipeline's `final/`. The F manifest and all its pinned files match between `review/` and `final/`. This is the local playable delivery; `public/content/` intentionally remains the canonical authoring source, following the same boundary as FLAC. Do not activate encoded output over those source packages.

Typecheck and 26 focused tests in six files passed, including real hosted finalization with both transformations, unchanged source guards, idempotence, policy selection, invalid paths and report pin verification. Tests cover pruning and publisher/catalog behavior. No media binaries or one-off scripts are committed. Preview servers started for this review are stopped afterward.
