# Saved Stillwell scenery package

25 October 2026. This offline work area integrates three saved NYC source candidate modules into the separate `nyc-f-remastered-r46` launch (`nyc-f-remastered` route, existing `r46` train). It does not author or generate assets. Candidate status remains `awaiting-user-visual-review`; complete saved approval, provenance, overrides and candidate manifest travel with the package. The seven candidate R46 exterior assets are explicitly excluded from integration.

The schema-2 package is independently copied into `/content/library/nyc-f-remastered-r46/<version>/`, published through `publishImmutable` with an atomic manifest alias. Current build is `679e6f9c5309eebd4087` (450 pinned files). Source build is `84f392af6282b3013177`. Saved replacements use additive `materialMode: pbr`; presentation selects `sceneryLighting: daylight` and includes candidate status, source build, per-target placement IDs/bounds and reference views.

| Replacement | Placements | Anchor bounds |
| --- | ---: | --- |
| Stillwell platform | 33 | 950–1175 m |
| Stillwell canopy | 16 | 1000–1135 m |
| Stillwell retaining wall | 12 | 950–1175 m |

These are placement anchor bounds, not a claim that every face lies inside that interval or that all scenery within it is remastered. Every source placement ID and transform remains exact. The remaining route, source R46 cab/panel, operating data, train recordings, signals, stops and service state are retained. The package verifier normalizes namespace and route identity and compares the entire service against the source after restoring exactly these three asset records. Train and panel JSON are byte-identical.

Normal `build:library` packaging validates all 126 saved resource hashes/sizes, glTF resource closure, all 86 transitive source dependency path/hash locks and the source runtime manifest before publishing. Three source mappings must match exact IDs, paths and hashes; stale, missing or duplicate targets fail. It copies only the selected remastered glTF closure (alongside the original playable source resources) and complete candidate metadata, without importing the train candidates. Common verification retains its original hash, reference, placement, signal, audio conversion and unmanifested-file checks; versioned packages are counted inside their pinned immutable version instead of counting older sibling versions.

Verification passed: `npm run typecheck`; three focused Node packaging/invariant tests; five library Vitest tests; `tools/library/build.ts`; all seven packages through `tools/library/verify.ts`; all seven headless service replays. Both F launches finish at 255.91666666666666 s and 2347.4044512045994 m, all three stops and departure cues, zero interventions and zero overspeed. All six preexisting package build IDs and the HK remastered default are unchanged. Focused negative tests exercise missing/stale/renamed/duplicate targets and missing/tampered saved resources. Initial library test invocation mistakenly used Node's runner for a Vitest file; it was rerun correctly and passed.

GPU appearance, motion, cab and audible journey review belong to the separate runtime work area. This report establishes package integrity and operating invariance; it does not record user visual acceptance or full-route remaster coverage.
