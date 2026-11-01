# Source dependency preflight

Bulk conversion distinguishes a genuinely absent file from a stale folder reference. It first uses the strict case-insensitive package resolver. On failure it inventories same-basename candidates **inside that railway package**, recording paths and SHA-256 hashes. Basename matches never become implicit substitutions, including a single match. Absolute paths, package escapes, symlinks and ambiguous case-insensitive paths retain the strict resolver's rejection behavior. This runs offline; no player/runtime lookup changes are involved.

New route results record `dependencyAudit` with missing, relocated, ambiguous, recovered or recovery-conflict findings. Used declarations, backgrounds, nested textures/animated objects and route media are tracked; findings on unused declarations remain informational. Asset-cache reuse carries findings into later variants and upgrades their usage when needed. Genuinely absent optional resources keep the existing authorized fallback policy.

Before reusing an older conversion or starting a remaster, run:

```sh
npm run bulk:check-dependencies -- --route route-08e23b193acff69f
```

Omit `--route` to audit all saved route results. `--library`, `--converted` and `--report` accept alternate roots/output reports. The default report is ignored `reference-content/bulk-conversion/dependency-preflight.json`. This command only reads source/conversion files and writes the report. It does not repair conversions or publish content. Exit 2 means a relocation/recovery needs review or reconversion. Legacy diagnostic-only findings lack reliable usage evidence and are conservatively surfaced for review; fresh conversion records actual usage.

For a relocated dependency, inspect the candidate piece and its visible/operational role. Add a reviewed entry to `source-path-recoveries.json` with the exact package root, requested root-relative path, target path, target SHA-256 and evidence. Paths are package-relative, including `Object/` or `Sound/`. Reuse the existing F entries when applicable. Do not add an unreviewed basename fallback or borrow from a neighboring package. The registry currently shares the twelve reviewed F track/tunnel relocations with the saved F remaster recovery tool.

Fresh `convertRoutes` automatically applies matching reviewed mappings only while the target hash matches. It records the resolved target and source hashes; changing/missing targets become recovery conflicts. Existing exact references take precedence over relocations. Tests can supply a scoped `pathRecoveries` list; normal imports use the checked-in registry. Always use a fresh private conversion/stage for review and preserve saved remastered siblings during ordinary family aggregation.

Publication refuses unresolved **used** relocations, ambiguous candidates and recovery conflicts even under generic scenery omission or exact limitation approval. Fix the path mapping or supply the intended dependency and reconvert. Old saved conversions with unresolved paths and no audit also require fresh conversion before republishing. This prevents an old green integrity report or broad omission approval from republishing avoidable holes. `IMPORT-REPORT.json` retains the source dependency audit alongside compatibility evidence. Canonical verification still checks packaged resource closure; it cannot discover source pieces that were omitted before packaging.

Regression checks:

```sh
npx vitest run tests/bulk-dependencies.test.ts tests/bulk-publish.test.ts tests/bulk-routes.test.ts tests/bulk-structures.test.ts tests/bulk-recovery.test.ts tests/bulk-verify.test.ts
npm run typecheck
```

The tests cover stale/ambiguous paths, reviewed hash changes, package confinement, exact-path precedence, retained rail bindings, nested texture and cached-variant usage, and publication refusal despite omission approval. Source geometry, timetable and handling remain the existing importer's responsibility. The F source validation under ignored `reference-content/dependency-preflight-validation/f-20261026/` applied all twelve reviewed mappings and retained exact normalized track geometry. Other legacy candidate matches remain review items; this validation did not republish the library or alter the playable remaster.

## Saved source-media decoding

`source-media-recoveries.json` binds exact source paths/hashes to reviewed saved PNG/PCM files. It is an offline recovery registry, not a runtime decoder or basename fallback. Route/train conversion validates applicable saved inputs before optional-asset handling; changed/missing inputs block the conversion rather than become a neutral texture or muted sound. Source identities remain the original compressed-file hashes.

Explicit authoring accepts a JSON `{sources:[{path,sha256,kind,evidence}]}` plan, with `kind` `texture` or `audio`:

```sh
node --import tsx tools/bulk/prepare-source-media.ts <source-library> <pinned-plan.json> <fresh-saved-directory>
```

Images use Sharp without resizing/redrawing. Audio authoring accepts the selected MS/IMA ADPCM sources and uses FFmpeg for complete PCM16 decoding at the native rate/channels, without trimming, filtering or gain. Save `provenance.json`, inspect the results and register only the reviewed mappings; normal conversion/publication never invokes this authoring command. The source library can be a caller-selected symlink, while content-selected child paths remain confined regular files.

To restore only missing original source cue/marker records from a fresh saved conversion, use a plan pinning owner manifests and each selected result/normalized document:

```sh
node --import tsx tools/content/restore-route-media.ts stage <public-root> <saved-conversion> <source-library> <pinned-plan> <fresh-work>
node --import tsx tools/content/restore-route-media.ts activate <work>
node --import tsx tools/content/restore-train-audio.ts stage <public-root> <fresh-work> <family>...
node --import tsx tools/content/restore-train-audio.ts activate <work>
```

Review the complete private stage before activation. Source-media restoration preserves existing cues, geometry, station operations, asset identities and train sound roles, records per-variant evidence, checks current hashes and keeps scoped backups. Generic family aggregation reapplies the registered train decodes idempotently. The registry's private saved inputs are required for matching sources; recover them on another checkout instead of bypassing the pins. See [the remaining-library report](../../docs/reports/remaining-library-remasters.md) for source scope, listening status and measured memory.
