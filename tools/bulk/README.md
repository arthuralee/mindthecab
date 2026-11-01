# Source dependency preflight

## Explicit playable publication

For separately downloaded batches, pass a source-bound `BulkPublicationPlan` instead of relying on legacy folder/name matching. The plan selects route/train IDs, exact source paths and byte hashes, explicit original family metadata and documented compatible pairs. A required source-folder mismatch needs a documented override naming that exact old folder. Unknown/missing IDs, changed pins, unsafe family metadata, undocumented pairings and operating-data patches fail. Other selected-source compatibility and dependency gates remain active. Source choices, scope and corrections remain in each variant's import evidence.

```sh
node --import tsx tools/bulk/publish.ts --converted-root <saved-conversion> --public-root <separate-public-root> --plan <publication-plan.json> --report-directory <new-reports> --dry-run
```

Remove `--dry-run` to package into the selected local root after inspecting the report. This performs no hosting upload. `--incremental` retains unrelated catalog entries when publishing a deliberate overlay; independent new-batch review should use its own root first. Plan-selected families are explicit, so they cannot be merged into similarly named older editions by legacy family inference. Default commands retain legacy behavior when no plan is supplied. `content/source-batches/hkhos-playable-publication.json` is the authored local HKHOS selection; it is not application/runtime configuration.

Regression checks: `npx vitest run tests/bulk-publication-plan.test.ts tests/bulk-publish.test.ts`.

Check every selected launch in a published independent batch, rather than the legacy first pairing per route:

```sh
node --import tsx tools/bulk/verify-services.ts --public-root <saved-public-root> --converted-root <saved-conversion> --plan <publication-plan.json> --replay-all --driver conservative --report <new-report.json>
```

This compares source stops, complete extent, published operating fields, source provenance and retained train handling for every launch. Only exact operating/handling signatures share full-driving replay evidence; artwork and train identity are excluded from that signature. The conservative offline driver uses ordinary door, power and service-brake commands, including zero-dwell terminal door service, without editing physics, state, schedules or source handling. It uses a lower approach speed and full service braking because the existing developer assistant's fixed braking estimate can overshoot other formations. The standard driver remains the default. Browser loading, visual review, listening and native plugin fidelity are separate checks. Progress and failures are retained per launch.

### Additive local installation

After independent package, driving and browser checks, install new families with `tools/content/install-library.ts stage <live-public-root> <incoming-public-root> <fresh-work>`, inspect `staging.json`, then `activate <work>`. The tool rejects owner/variant/launch identity collisions and unsupported incoming selections. It copies only new regular-file owners, references existing owners unchanged during verification, appends catalog entries while retaining all existing entries/default/top-level metadata, and saves the original catalog.

Activation checks live and incoming catalog/owner hashes, the exact staged catalog and each staged owner, then verifies complete pinned dependencies. A changed library requires fresh reconciliation/staging. It moves only the new families and switches the catalog atomically; pre-switch failures move those new families back. Existing owners are never replaced, reaggregated or removed. `activation.json` retains added owners, preserved hashes and verification. This is local installation, with no hosting operation or art-approval promotion. Tests: `npx vitest run tests/install-library.test.ts`.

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

Animated source meshes retain literal numeric `RotateXFunction`, `RotateYFunction` and `RotateZFunction` values as offline rotations about native default axes, applied before object position. Normals rotate without translation. Dynamic rotation expressions and custom directions remain unsupported rather than being evaluated or silently flattened. Source signal-state compilation remains independently guarded.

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

Images use Sharp without resizing/redrawing. Audio authoring accepts the selected MS/IMA ADPCM sources and uses FFmpeg for complete PCM16 decoding at the native rate/channels, without trimming, filtering or gain. Explicit empty PCM placeholders, including the exact complete 36-byte format-only header with no data chunk, use the existing one-silent-frame normalization at source rate/channels/bit depth; no recording is invented. Saved recoveries retain an individual method so silence preparation is not mislabeled as ADPCM decoding. Save `provenance.json`, inspect the results and register only the reviewed mappings; normal conversion/publication never invokes this authoring command. The source library can be a caller-selected symlink, while content-selected child paths remain confined regular files.

To restore only missing original source cue/marker records from a fresh saved conversion, use a plan pinning owner manifests and each selected result/normalized document:

```sh
node --import tsx tools/content/restore-route-media.ts stage <public-root> <saved-conversion> <source-library> <pinned-plan> <fresh-work>
node --import tsx tools/content/restore-route-media.ts activate <work>
node --import tsx tools/content/restore-train-audio.ts stage <public-root> <fresh-work> <family>...
node --import tsx tools/content/restore-train-audio.ts activate <work>
```

Review the complete private stage before activation. Source-media restoration preserves existing cues, geometry, station operations, asset identities and train sound roles, records per-variant evidence, checks current hashes and keeps scoped backups. Generic family aggregation reapplies the registered train decodes idempotently. The registry's private saved inputs are required for matching sources; recover them on another checkout instead of bypassing the pins. See [the remaining-library report](../../docs/reports/remaining-library-remasters.md) for source scope, listening status and measured memory.

## Saved CSV source expansion

`expand-source.ts` is used by ordinary route conversion for `$Include(...)` and integer `$Rnd(min;max)` directives. It accepts explicit library/package/source roots and a seed; bulk conversion seeds it with the exact root source hash. Weighted alternatives and include offsets follow native expression semantics. A single deterministic choice is compiled into the saved route, rather than rerolled by packaging or the browser. Nested includes resolve relative to the declaring file, remain inside the railway package and reject symlinks, missing alternatives, cycles and bounded-input/output excess. Native programs and source scripts are never executed.

The saved `sourceExpansion` record contains every input path/hash, actual choices/weights, expanded-text hash and expanded-line → original-file/line/offset mapping. Source IR retains the expanded text; original archives and the original source hash stay unchanged. Source line numbers in expanded commands refer to this mapped text. Canonical import evidence and source manifests retain the complete expansion pins, including unselected alternatives; independent bulk verification checks them against the source snapshot. Publication consumes saved assets and choices without invoking expansion.

Missing includes fail conversion, since an unavailable file could contain operating data. This replaces the earlier partial-normalization omission for unresolved includes. Malformed optional structure/texture declarations may be reported and omitted under the existing scenery policy without joining lines or reconstructing values; malformed explicit Track expressions remain errors. Semicolon annotations on chainage markers retain the native numeric position.

Verification: `npx vitest run tests/bulk-expansion.test.ts tests/csv-syntax.test.ts tests/bulk-routes.test.ts tests/bulk-verify.test.ts tests/bulk-publish.test.ts tests/bulk-dependencies.test.ts`.

## Approved source corrections

`source-corrections.ts` applies explicit whole-line edits during offline conversion, before include/random expansion. A `SourceCorrectionPlan` must have `status: "accepted"`, `scope: "personal-use-local-only"` and actual `userEvidence`. Each edit pins the exact library-relative source path, original byte SHA-256, one-based line, original/replacement text, physical line count (excluding a final newline sentinel), and reason. Changed source bytes, shifted anchors, duplicate line edits or multiline replacements fail. CRLF/LF boundaries and all unedited text remain exact. The archive and extracted source file are never rewritten.

Pass the plan as `sourceCorrections` to `convertRoutes({library,output,variants,sourceCorrections})` when using an independent batch. The ordinary fixed-root command also accepts `npm run bulk:convert -- --source-corrections <accepted-plan.json>`; its existing generated-output replacement/publication behavior still applies, so do not use it for a private batch or shared-workspace experiment.

Route results and source IR retain the complete plan/hash, original byte hash, exact edits, prepared-text hash and limitations. IR additionally saves original and prepared text. Include expansion continues to pin original source bytes and confines every remaining include normally. Canonical per-variant import evidence preserves the approval and limitations; original source hashes remain in the package provenance. Independent bulk verification replays the saved plan against original source bytes and rejects changed correction evidence or prepared text even when an output hash snapshot was refreshed. This is an approved source limitation, not evidence that an absent file's unknown content was recovered.

Checks: `npx vitest run tests/bulk-source-corrections.test.ts tests/bulk-expansion.test.ts tests/bulk-verify.test.ts tests/bulk-publish.test.ts`.
