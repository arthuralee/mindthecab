# Repository script audit — 26 October 2026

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

The initial full suite found two existing stale catalog expectations: `tests/library.test.ts` required retired short/original F launches, and `tests/train-compatibility.test.ts` required the retired shortened Tsuen Wan/A246 launch. Those assertions need to follow retained offerings while preserving the underlying loader/compatibility checks.
