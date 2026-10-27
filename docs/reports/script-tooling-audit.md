# Repository script audit — 26 October 2026

The [per-file inventory](script-tooling-inventory.json) records 206 tracked tool/browser entries: 69 removed, 13 moved/generalized and 124 retained. A further 46 agent-authored ignored task executables were removed. Dead scene-only tests and their old guides were removed with their implementations.

This audit covers tracked offline tools and browser scripts, plus agent-authored task scripts in ignored `reference-content/` folders. Application/importer/runtime source, downloaded railway assets, saved candidates, approval/provenance records, captures, conversion inventories and recovery backups are preserved. Upstream OpenBVE/Mono code, Vite caches and generated preview bundles are dependencies/output, not task scripts to prune.

The current command guide is [tools/README.md](../../tools/README.md). Historical reports describe the commands used at their checkpoints; removed commands there are evidence, not instructions for a new publication. Git history preserves deleted tracked source.

## Reusable tools retained and named by purpose

- Saved-file confinement/pin/control validation moved from the R46 folder to `tools/content/saved-inputs.ts`.
- Shared glTF rail detailing moved from the F folder to `tools/remaster/railProfiles.ts`.
- Reusable members, UV-fitted facades/rails and append-only signal housings moved out of the old NYC studies into `tools/remaster/{meshPrimitives,sourceMeshDetails,signalHousing}.ts`. Fixture tests now run in the normal test suite instead of a private-content study configuration.
- Periodic normal/ORM map authoring is now `tools/remaster/author-material-maps.mjs`, with an explicit fresh output directory, size and material selection.
- Repeated private Vite servers became `tools/content/preview.ts`, accepting any saved stage/overlay. The active C341 wrapper shares it.
- C341 acceleration/brake trial logic became `tools/content/benchmark-train.ts`, accepting any normalized train, every available notch, a target speed and an optional new report. Trials are bounded and report unreachable targets.
- The old Island cab readings retained for migration calibration are explicitly named `islandCabReadings.ts`.
- The general static source-route auditor accepts an explicit library and fresh report path instead of overwriting a historical report in `docs/`.

## Obsolete tooling removed

The standalone NYC conceptual/source viewers and short-departure author/export/verification scripts are superseded by full F saved publication. Their useful geometry/map logic was extracted first. Their duplicate static CSV-object adapter is covered by the production B3D/CSV importer.

The procedural Island concept exporter, its dedicated art scenes and scene-only tests were removed. Source-bound full Island authoring, saved-package assembly, migration support and the retained A246 calibration remain. The rejected dimensional R46 exporter/publisher and its candidate-only tests were removed; ordinary R46 publication retains the photographic candidate, and shared boundary checks have independent fixture tests.

Completed Island/Tsuen Wan retirement launchers, the duplicate-R46 catalog migration, the original-F audio activation launcher and the flange-report patcher were removed. Durable retirement/consolidation/audio policies remain in normal publication. Generic train retirement and scoped brightness/Piccadilly publishers remain useful operations and were retained.

## Verification boundaries

Shared-helper and new utility fixture tests, source-bound remaster tests and TypeScript checks exercise retained behavior. No remaster generation, live owner publication or production upload is part of this cleanup.

The initial full suite found two existing stale catalog expectations, now corrected: `tests/library.test.ts` required retired short/original F launches, and `tests/train-compatibility.test.ts` required the retired shortened Tsuen Wan/A246 launch. Those assertions now verify retained offerings and reject the retired IDs while preserving the loader/compatibility checks.


## Browser/private task cleanup

Milestone-numbered snapshot scripts, retired short-service captures, completed retirement checks and the original-F announcement verification scripts were removed. Current regression checks retain their feature names; service selection now follows the retained catalog where earlier defaults were retired. The station-list test derives indices from the full service, including its turn-back siding and actual terminus.

`tools/ui/capture-route.mjs` replaces the fixed library-image script and captures any requested service/distances. `tests/browser/capture-service-audio.mjs`, `audio-delivery-hold.mjs` and `audio-harness.html` replace M3-named acoustic tools. The analyzer lives at `tools/audio/analyze-captures.py`, accepts arbitrary capture/loop paths and optional user-supplied cue timings, measures true stereo silence and refuses saved-report overwrites. Comparison captures require matching simulation hashes; a single capture makes no comparison claim. See the [browser guide](../../tests/browser/README.md).

The 46 ignored task scripts covered Taipei import/tunnel repair, C341 camera/brightness/handling/publication, temporary R46/A279 viewing experiments and the old runtime migration. Shared preview/benchmark behavior was promoted before deletion. Source hashes are retained in the inventory; saved JSON/PNG/WAV/media, candidate mappings, approvals, manifests, conversion inventories, publication logs and recoverable owner/catalog snapshots remain. A temporary recovery archive of just the removed private scripts was saved outside the repository at `/tmp/mtrsim-retired-task-scripts.tar.gz`.

## Final verification

- Full Vitest suite: **104 files, 505 tests passed**, including the real canonical session-loader and representative ordinary-control full-service replays.
- TypeScript checks passed, including standalone checks for shared tools and retained R46 photo authoring. Hosted production build passed.
- Four Python extraction tests passed. A synthetic source-route audit verified explicit input/output and existing-report rejection.
- All retained JavaScript/Python tool syntax and relative imports checked; npm entries and active guides have no references to removed commands.
- Installed library verification: **109 launches, 15 owners, 65 variants, 10,466 pinned files** (1,486,194,195 bytes). Catalog and all owner manifest hashes match the pre-cleanup snapshot.
- Actual saved R46 photo assembly passed without publication: both formations, 523 output files. Its authoring entry now reads the same private source-retirement archive as its publisher instead of requiring the retired live original.
- Shared train benchmark exercised the retained C341: all four power notches reached the 80 km/h target; full-power 0–80 took 29.72 seconds. All six service-brake notches and emergency braking stopped. These are level-track simulation diagnostics, not real-train validation.
- Localhost browser checks passed for library labels, startup/retry, signal-setting persistence, full-service station jumps and audio delivery hold/resume. Generic route capture verified 317.5 m and 700 m with fresh frames. Generic audio capture produced 86.55 seconds through first arrival plus the review tail; ffmpeg analysis decoded the actual capture. Synthetic audio verified right-channel-only silence is not mistaken for full stereo silence, custom excerpts, loop metrics and overwrite rejection.

Browser captures were mechanical headless smoke checks; no new artwork or listening acceptance is claimed. No runtime/importer source, saved artwork, handling profile, playable package or production catalog was changed by this audit. The audit's private localhost server is stopped after verification.
