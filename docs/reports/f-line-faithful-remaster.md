# Full F line faithful-realism preview

26 October 2026. Arthur selected **A — Faithful realism**, confirmed the lowest-effort direction, and emphasized the overall moving-cab feeling rather than texture inspection. The full supplied F family now has 36 additional remastered service variants. This is a playable first visual pass awaiting Arthur's assessment of the overall feel; the generated style studies were not game screenshots or a promise of identical rendering.

## Feedback update

The initial publication below is historical. Arthur subsequently reported seven track/platform/color issues. The content-only [track and Lexington recovery](f-line-track-recovery.md) records the saved v6 repairs and current verification/publication. It restores supplied source pieces, retains source baked tone, and adds narrow continuations at three uncovered switch blocks. No new detail-art pass was undertaken.

## Delivered scope

The pass changes 23 shared source texture/backdrop inputs and 393 distinct mesh resources across the full service family. It restores concrete and timber, adds restrained ceramic/painted-steel/rail surface artwork, fits rail profiles below existing source rail tops, and reuses source-matched saved Stillwell/departure architectural improvements. A quiet generic urban daylight panorama replaces the former mountain compatibility image. Original black/tunnel background transitions remain. The skyline is artistic compatibility content, not a surveyed view of New York.

The emphasis is broad surfaces, readable railway silhouettes and continuity from the cab. Station names, mosaics, colour bands, advertising, passengers and much inherited artwork remain source-authored; individual objects were not exhaustively rebuilt. Source roof authorship credits Ipaclansite and BStyles. The earlier saved architectural studies and original import reports retain their source attribution and dependency evidence.

All original placements/transforms, track geometry, stops/timetables, route signals, speed limits, brightness transitions and available route recordings/announcement bindings are retained. Both existing remastered R46 formations and their train/cab/audio owners are reused. The 2.50 m eye position and 5° downward pitch remain unchanged. There are no `src/` changes, runtime appearance modes, generation during packaging, new operating assumptions or retired originals in this work area.

Across the repeated service variants, 514,034 of 1,069,104 source placement instances reference changed meshes. This is shared coverage, not half a million separately authored objects. Every one of the 1,302 service-stop entries has a changed mesh within 225 m, including the Culver local stations absent from the first representative express service. All 36 supplied variants retain their full existing geometry and service extent through 179th Street/lay-up where authored; no shortened replacement was introduced. Geometry extent and actual stopping-pattern coverage remain separate facts in each saved mapping.

## Saved content and publication

- Saved full candidate: ignored `reference-content/remaster/candidates/f-faithful-v2/`. `approval.json`, `mappings.json` and `verification.json` record exact files, hashes, prompts/tool inputs, source-study selection, source locks and limitations. Earlier sample/v1 candidates remain separate evidence.
- Owner: `public/content/routes/nyc-f-remastered/`; full variants use `<original-variant-id>-remastered`. The older three-stop partial remaster remains available with its existing identity and coverage.
- Family build: `b9dc6ee63d582cb4afef680f`.
- Every original full-service launch has a sibling ending `-route-remastered`; all 216 authored launch/configuration links are retained in those siblings. The 255 preceding library launches remained byte-for-byte unchanged in the catalog comparison.
- Publication/backup: ignored `reference-content/f-faithful-publication/full-v2/{staging.json,activation.json,original-public/}`. Only the remastered F owner and catalog were activated. The original F manifest was unchanged. Unaffected live families, including concurrently published Taipei content, were preserved.
- After activation, that stage is partial because its owner moved to the live tree. Its backup contains only the prior remastered F owner and catalog; neither directory is a complete-library restore source.

Saved publication is implemented in `tools/f-remaster/publish.ts`; authoring is a separate explicit operation. Source or saved-output hash conflicts stop publication. Generic family aggregation retains sibling IDs and pinned saved evidence instead of overlaying them with newly imported original IDs. Existing family tests cover deterministic saved aggregation, matching-ID overlays, sibling retention, immutable hash failures and owner-boundary rejection.

## Verification and bounded review

Sixteen focused geometry/package/family tests passed, along with strict scoped TypeScript checks. The saved-candidate verifier checked all 2,802 output pins, transitive glTF resources, retained original geometry prefixes and the winding of 60,840 appended rail triangles across unique assets. Staging deep-compared every non-appearance service field and all placements for all 36 variants. Existing launch overrides retain their source stops, sound cues and train identity, with only the new launch/route identities retargeted.

Canonical verification before activation covered 471 launches, 16 families, 102 variants, 15,125 pinned files and 3,567,731,660 bytes. Activation repeated verification and checked the catalog and both F manifests again immediately before switching. These are dated whole-library verification counts, including other work, not the size of the remaster alone.

Visible in-app-browser checks exercised the representative full service's normal start flow, Stillwell departure, West 4th Street and keyboard departure into its tunnel. A second Culver-local service was inspected at Smith–9th, West 4th Street and the 179th Street terminal using the existing route scanner; requested positions were confirmed ready. Terminal review used the station selector to establish exact 44,845 m chainage. The route scanner is an existing internal inspection tool; normal play uses the same packages and renderer. No console warnings/errors were reported in the inspected full-candidate session. The ordinary library showed all 74 F variants, including the 36 new `[Remastered]` full variants; selecting the Coney Island–179th NTT service and existing eight-car R46 launched the expected canonical service URL without a shortened-test label on the selected variant. Captures, `review.json` and the sampled motion report are under ignored `reference-content/evidence/f-faithful-v1/`.

The representative sample reached roughly 36 km/h with scenery ready, no failed resources and no reported runtime errors. Its in-app-browser moving-frame p95 was 43.3 ms over 1,868 moving samples. This is a bounded smoke-check under changing shared desktop load, at the browser's default narrow viewport, and is **not** a controlled before/after benchmark or acceptance of the project's 1080p performance target. The first sample predates the final urban backdrop and two extra shared concrete bindings; final-family static checks and subsequent station reviews cover those additions. Full-length driving, every branch in motion, and user visual acceptance are not claimed.

The image-map accounting adds about 5.3 MB of raw mapped PNG bytes and approximately 10.9 MiB of decoded base-level pixels before deduplicating repeated replacement images. This is not measured resident GPU memory; mipmaps, shader/geometry costs and renderer caches are separate. The material changes were deliberately kept bounded instead of upscaling every source image. No acoustic changes were made, so no new listening acceptance is claimed or required for changed recordings.

## Review link and next step

The dedicated preview runs at <http://127.0.0.1:5188/> against the activated library with HMR disabled. A representative full-service launch is:

<http://127.0.0.1:5188/?service=bulk-route-08e23b193acff69f-train-r46-2014-8-car-route-remastered>

Choose the F group and a `[Remastered]` full variant through ordinary library selection, then the existing R46 formation. Evaluate the overall view while driving and dwelling. The original offerings remain available for comparison. Style A is selected; the playable candidate and all inherited import/operational limitations remain pending Arthur's review. Further detail work should follow concrete feedback rather than an exhaustive texture backlog.
