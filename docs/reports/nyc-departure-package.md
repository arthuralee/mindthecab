# Saved NYC departure package

The separate `nyc-f-remastered` route consumes the saved candidate at ignored `reference-content/remaster/candidates/nyc-departure-v1`. Packaging never invokes generation. Its approval status remains `awaiting-user-visual-review`; the source study authorization does not approve this new candidate. Original `nyc-source-v1` is retained unchanged.

The earlier pre-signal-housing snapshot build `1e4c2b17351eb7bfee35` contains three retained Stillwell substitutions and 25 departure entries affecting 221 explicitly locked placements. Delivery contains 531 pinned files, 402 assets and the original 1245 placements. It includes restored saved facade rasters and both flyover families. Normal-cab reference views are 1145, 1250, 1450, 1650 and 1723 m. This is partial route coverage; the reference views do not claim every visible asset is replaced.

New entries identify exact source asset IDs, paths and SHA-256 hashes, explicit placement IDs and SHA-256 hashes of entire original placement records. Shared sources are cloned into dedicated remaster asset IDs; only declared placement asset references change. Positions, angles, kinds and source-line metadata remain identical after normalization. Source anchors at 1125 m can span the actual cab start at 1145 m. Forward visual review ends at the West 8th approach around 1723 m.

The builder validates all saved file sizes and hashes, original and remastered glTF dependency closure, unique resource and source-lock names, exact source hashes, transitive source dependencies, missing or stale targets, duplicate placement assignments, and escaping paths including symlinks. Immutable delivery identity hashes the source manifest, saved manifest, approval, provenance, overrides and both packaging implementation modules.

The verifier normalizes delivery URLs and documented route identities, restores only declared scenery records, and compares the whole resulting service with the pinned F source. It separately checks replacement asset identity and source metadata. The source R46 train definition, cab panel, recordings, simulation, stops, signals and non-target assets remain unchanged. The whole original source package is retained beside saved replacements. No streamed Hong Kong cab behavior is introduced.

At that historical checkpoint, five packaging tests passed, including missing/tampered resources, stale source targets and placement transforms, duplicate records and unsafe paths. All seven delivery verifications and all seven headless replays passed at that checkpoint. Every replay completes with zero interventions; original and remastered F services both complete in 255.91666666666666 simulation seconds.

The six baseline deliveries retain their existing build IDs: NYC F `84f392af6282b3013177`, Island A246 `2b6ba42ef1adc6ecd9f1`, Island A279 `875a7e845953a97fbf47`, Tsuen Wan A246 `75eccf4f25e788bd62ff`, Tsuen Wan A279 `a8b458b83f1c87f78d56`, and the independently verified existing Island remaster `7edda7fa65019fa63d40`.

## Historical isolated production verification

Concurrent Island Line edits in the shared working directory temporarily failed TypeScript (`ImportedTrackBlock` imported from a module that does not export it). Those files were left untouched. Production verification instead used Git HEAD `89cd6bf3a8af5bf9cdfa8b7d3abe0db89920ade6` plus only these NYC work-area files:

- `tools/library/build.ts`, `stillwell.ts`, `stillwell.test.ts`, `departure.ts`, `departure.test.ts`
- `tools/ui/capture-library.mjs`
- `tests/browser/nyc-departure-views.mjs`
- `tools/nyc-departure/**`

The isolated source snapshot is `/tmp/nyc-departure-verify-source`, with source assets, reference content and dependencies symlinked to the workspace. All renderer and simulation source files are exactly HEAD. TypeScript and production build passed; all seven delivery checks and headless replays passed again in that snapshot. The successful isolated `dist` was copied to the workspace `dist` for GPU review. No concurrent Island source changes are included in this build.

Evidence is saved under ignored `reference-content/evidence/nyc-departure/package/`: `build-isolated.txt`, `verify-isolated.txt`, `replays-isolated.json`, plus earlier snapshot logs. Runtime normal-cab evidence and visual findings belong to the runtime report. User visual approval remains pending.

## Closeout verification, 25 October 2026

The canonical library is now `/content/catalog.json`; separate route/train families live under `/content/routes/` and `/content/trains/`. The live `nyc-f-remastered` route-family manifest inspected during closeout is build `4a96390deb16794ea7a2544a`, with 30 recorded replacements and 443 family file pins. Family build IDs and file counts use a different scope from the old combined deliveries above.

The archived combined preview at `reference-content/staging/public/content/library/nyc-f-remastered-r46/` is build `5cb00c3440742e991304`, with 545 pins and 30 replacements. The read-only `verifyStillwell()` check passes for that archive, including whole-service normalization and source R46 cab/train preservation. This is a recovery/preview compatibility check; the canonical family verifier and current browser review are separate integration evidence. `buildStillwell()` and `verifyStillwell()` now default to the private staging root, matching `tools/library/build.ts`; neither should be used as a direct family publication command.

The saved candidate contains 27 placement-scoped departure entries affecting 223 placements plus three retained Stillwell entries, 184 locked resources and 34,363,840 bytes. The later two entries append opaque housings to the source signal states at 1155 m. Six geometry/signal tests, five packaging tests, the strict authoring/packaging TypeScript check, and the read-only candidate verifier pass during closeout. No export, broad library build, preview recapture or package publication was run. Changing helper code does not rewrite the already saved archive; its build identity remains historical until explicit staged packaging. User visual approval remains pending.
