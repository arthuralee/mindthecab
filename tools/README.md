# Conversion and remaster tools

Run commands from the repository root. Start with the [content workflow](../docs/content-workflow.md), [shared-workspace precautions](../docs/agent-handoff.md) and, for creative work, the [remastering skill](../skills/remaster-route/SKILL.md). Saved candidate assets and approval records remain authoritative; authoring and publishing are separate operations.

## Reusable entry points

| Task | Command or module |
| --- | --- |
| Serve the tiny isolated development library | `npm run dev:fixture`; see [cloud development](../docs/cloud-development.md) |
| Prepare dependencies and verify cloud development | `bash tools/cloud/setup.sh` |
| Rebuild the saved development fixture into a fresh root | `node --import tsx tools/fixtures/build.ts <source-directory> <new-public-root>` |
| Author an original N Judah/Siemens preview into a fresh isolated library | `node --import tsx tools/muni-n-judah/build.ts <authoring-directory> <new-public-root> [saved-material-directory]`; see [original route authoring](muni-n-judah/README.md) |
| Extract downloads, preserving source identities | `python3 tools/extract-bve-library.py --help` |
| Audit source route syntax | `python3 tools/audit-bve-routes.py <source-library> --output <new-report.json>` |
| Convert, publish and verify saved imports | `npm run bulk:convert`, `bulk:publish`, `bulk:verify`; see [bulk guidance](bulk/README.md) |
| Check source dependencies before remastering | `npm run bulk:check-dependencies -- --route <source-route-id>` |
| Stage/activate a saved sibling route family | `node --import tsx tools/remaster/route-sibling.ts stage <saved-candidate> <fresh-work-root> [public-root]`; after review, `activate <work-root>`; source/output hashes, operations and nonvisual bytes are guarded |
| Check full-service semantics and driving | `npm run bulk:verify-services` |
| Verify the installed library | `npm run verify:library` |
| Preview any saved complete stage or partial owner overlay | `node --import tsx tools/content/preview.ts <saved-public-root> [port] [--isolated] [--cache-dir <directory>]`; use a separate ignored cache directory for concurrent previews to avoid stale shader/dependency imports |
| Measure any normalized train's acceleration and braking | `node --import tsx tools/content/benchmark-train.ts <train.json> [target-kmh] [new-report.json]` |
| Author periodic normal/ORM maps into a fresh directory | `node tools/remaster/author-material-maps.mjs <new-output-directory> [size] [tile,concrete,paint,timber]` |
| Upload selected owners to hosting | `npm run upload:content:dry-run -- --launch <launch-id>`; repeat `--launch` to select more services |
| Publish authored catalog labels without package uploads | Edit `content/library-metadata.json`; `node --import tsx tools/hosting/catalog-metadata.ts local public <new-evidence-directory>`; production: `node --env-file-if-exists=.env --import tsx tools/hosting/catalog-metadata.ts remote <new-evidence-directory>` |
| Privately archive and prune the retired F package records | `node --import tsx tools/content/prune-retired-f.ts stage public <fresh-private-work-root>`; review `staging.json`, then `activate <private-work-root>` |
| Archive and remove an obsolete production package version | `node --env-file-if-exists=.env --import tsx tools/hosting/retire-package.ts archive <routes|trains> <family> <version> <exact-private-source-owner> <fresh-private-evidence>`; after switching production, `delete <verified-private-evidence>` |
| Capture any service at matching inspection distances | `node tools/ui/capture-route.mjs <service-id> <distance,distance,...> <new-evidence-directory>` |
| Batch static geometry into a separate pinned delivery tree | `node --import tsx tools/content/geometry-delivery.ts <source-public-root> <new-delivery-root> /content/routes/<family>/manifest.json`; see [geometry delivery](content/geometry-delivery.md) |
| Capture/analyze source audio and loop joins | [browser/audio review guide](../tests/browser/README.md) |
| Audit announcement provenance, recording-set style and launch overrides | `node --import tsx tools/audio/audit-announcements.ts <public-root> <source-library-root> <policy-json> <fresh-evidence-directory> [saved-recovery-directory] [pre-repair-owner-directory]` |
| Author explicit announcement corrections from a saved candidate | `node --import tsx tools/content/author-announcement-corrections.ts <base-candidate> <correction-plan.json> <source-library> <fresh-candidate>` |
| Stage/activate saved F announcement corrections | `node --import tsx tools/content/publish-f-announcements.ts stage public <fresh-work-root> [saved-candidate]`; verify, then `activate <work-root>` |
| Transcribe hash-pinned recordings locally for content review | `python3 -B tools/audio/transcribe-recordings.py <source-root> <plan.json> --output <fresh-evidence-directory> --model-cache <model-directory> [--model base.en --threads 4]` |
| Prepare selected recorded train clips | `node --import tsx tools/audio/prepare-recorded-clips.ts <recording-root> <plan.json> <new-output-directory> <flac-cache>`; pinned sources, explicit clip times/filters/levels, periodic loops and verified 16-bit FLAC. Bind saved clips with `tools/content/recorded-train-audio.ts`; example: [N Judah](muni-n-judah/README.md) |
| Benchmark saved audio as FLAC or Ogg Opus | `python3 tools/audio/benchmark_audio.py <input-directory> --output <new-evidence-directory> [--codec opus --bitrates 96,128]` |
| Build a complete FLAC delivery tree from pinned master packages | `npm run build:audio-delivery -- <source-public-root> <new-delivery-public-root> <cache-directory>` |
| Build normal playable delivery with FLAC and configured geometry optimization | `npm run build:delivery -- <source-public-root> <new-delivery-public-root> <audio-cache-directory>`; see [geometry delivery](content/geometry-delivery.md) |
| Render matched original/codec listening samples | `python3 -B tools/audio/create-listening-samples.py <benchmark-report.json> <plan.json> --output <new-directory>` |
| Compare native simulation trajectories | [reference probes](reference/) |

The preview serves `/content/` files from the selected stage, falling through to the installed library for files absent from a partial overlay. A complete stage must contain its own catalog. It listens only on localhost, disables HMR, and does not build, activate or approve content. `--isolated` requires a complete catalog, uses only the selected public root, and returns 404 for absent content without live-library fallback. Port `0` chooses an available port starting at 4192. Stop the server you started after review.

The train benchmark uses normal simulation commands on level track for every power/service-brake notch and emergency braking. It retains source delays, jerk and handling. Trials stop at their time bound and report unreachable targets; the output is a diagnostic, not validation against a real train. Input files remain unchanged and an existing output report is never overwritten.

The audio benchmark requires `ffmpeg`, `ffprobe` and Python `numpy`; FLAC mode also needs reference `flac`. The former `benchmark-flac.py` was renamed `benchmark_audio.py` when Opus comparison was added. FLAC mode compares levels 5 and 8 (`--levels` overrides), verifies PCM roundtrips, and saves the highest-level candidates plus `report.json`. By default it retains existing FLAC/integer precision and rounds float/MP3 to 24-bit (`--float-bits 16` compares 16-bit). **`--target-bits 16 --avoid-clipping` benchmarks uniform 16-bit FLAC**, including exact promotion of old 8-bit samples and explicit rounding of higher-precision inputs; matching existing FLAC is retained. `--avoid-clipping` records minimum attenuation for unrepresentable peaks and quantization errors, never described as lossless.

**`--codec opus --bitrates 96,128` compares Ogg Opus VBR**, retaining every bitrate's candidate. It uses audio mode, complexity 10, 20 ms frames, 48 kHz output and source channels. Source float PCM is not gain-normalized or integer-quantized. Single-frame silent placeholders are resampled as exact zeros directly because FFmpeg's resampler otherwise emits an empty stream. Decoded duration (within one 48 kHz frame), channels and finite samples are checked; perceptual quality and browser support are separate. Both modes check canonical input pins, direct asset reachability and package/catalog concurrency. Codec failures or changed inputs fail the report. Nothing is published. Run integration coverage with `python3 -B tests/test_flac_benchmark.py`. See the [FLAC](../docs/reports/flac-audio-benchmark.md) and [Opus comparison](../docs/reports/opus-audio-comparison.md) reports.

The listening renderer takes a verified benchmark and an explicit JSON array of `{file,label,startSeconds?,durationSeconds?,repeat?,playbackRate?}`. `file` is relative to the benchmark input root. `--variants 96,128` selects candidates (default). It verifies hashes, decodes complete files before cutting identical excerpts, optionally repeats/pitches each arm equally, and saves per-excerpt and combined float WAVs plus `samples.json`. Mono is duplicated into stereo for the montage. Only a shared per-excerpt review gain prevents clipping across all arms. WAV wrappers avoid another lossy encode and are not download-size evidence; use the benchmark's encoded sizes. A new output directory is required; no task paths are embedded in tooling.

The announcement audit is read-only. Its authored policy explicitly selects catalog IDs and maps source-set prefixes to styles; it never infers style from route names or container extensions. It checks owner/service/audio pins, original route/recording hashes, saved recovery mappings and source anchors, plus every launch's full station-cue overrides. Optional pre-repair owners distinguish additions, preserved recordings and replacements. It writes every cue and mismatch as JSON/CSV; style classification still needs reviewed source-set evidence. `content/f-announcement-audit.json` is the scoped F policy. Run `npx vitest run tests/announcement-audit.test.ts tests/f-announcements.test.ts` for provenance, container-independence, preservation and input-conflict coverage.

`content/f-automatic-announcement-corrections.json` pins 150 reviewed Automatic Local cue replacements to exact route/stop/announcement anchors and old/new recording hashes. Authoring consumes the unchanged saved-v2 base and original recordings into private `reference-content/f-announcement-repair/saved-v3/`; no speech is generated or inferred from extensions. The F publisher preserves all non-audio fields, existing assets and unaffected variant bytes, updates matching launch overrides, checks idempotence and the complete library, archives the old owner/catalog, then activates only that owner/catalog. Missing or changed inputs stop publication. Generic family publication and saved F remaster publication consume v3; the hosting CLI rejects an owner that lacks the authored corrections. Legacy extension/cross-set fallback authoring now stops for an explicit mapping. Regression coverage: `tests/announcement-corrections.test.ts` and `tests/f-announcements.test.ts`.

The local transcriber requires `faster-whisper` in the selected Python environment (the F audit used 1.2.1). Its plan is a JSON array of `{path,sha256}` relative to the caller-selected source root. It validates confinement/hashes, downloads the requested model to the explicit cache, records model/engine pins and writes transcripts with timestamps and model confidence. Audio stays local. No station-name prompt or previous-recording context is supplied. Speech recognition, especially proper names in noisy conductor audio, is fallible; transcripts do not establish speaker identity or announcement style and must not automatically rewrite package bindings. Unit coverage: `python3 -B tests/test_audio_transcription_plan.py`. Keep complete model/transcript evidence private; no app or package changes occur.

Material maps are mathematical appearance recipes, not recovered scans. Size defaults to 1024; the optional comma-separated material selection defaults to all four. Output requires a new directory. Packaging must consume reviewed saved maps rather than invoke this authoring command.

## Shipping audio

All hosting uploads and upload dry runs now perform the FLAC delivery build **after** source reconciliation, approved audio recovery and retirement pruning. No per-file size fallback is used: every shipped recording is native 16-bit FLAC. The immutable `flac16-v1` cache uses the benchmark's verified level-8 encoder, round-to-nearest-even conversion and minimum headroom adjustment. It preserves sample rate, channels and frame count, verifies PCM roundtrips, and retains existing 16-bit FLAC bytes. Changed, missing, corrupt or ambiguous cache/input files fail; they are never muted or silently substituted. Requirements for uncached authoring are `python3`, `numpy`, `ffmpeg`, `ffprobe` and reference `flac`. Ordinary fixture development needs none of these external media tools.

`flac-delivery.ts` builds a **new complete public root** and refuses an existing/in-place destination or symlink inputs. It rewrites audio URLs and all dependent runtime JSON pins/byte counts/build IDs, deduplicating within each family, while retaining asset IDs, source paths/hashes, sound roles, operating data, catalog bytes and exact review/import evidence. Each changed owner gets pinned `AUDIO-DELIVERY.json` provenance. Authored packages under `public/content/` and saved recovery/remaster inputs remain masters; do not replace them with delivery output, because saved publishers use their exact source pins. Rebuilding from those same masters/cache is deterministic and a delivered tree is idempotent. The hosted application build excludes the raw library; use the hosting publisher for release content rather than copying a normal Vite `dist/content/` master tree.

For a local full-library review, build to a fresh private directory, then use `preview.ts <delivery-root> <port> --isolated`. Stop that server after review. `check-audio-decode.mjs <delivery-root>/audio-delivery-build.json <new-result.json> chrome firefox webkit` checks all final FLAC files. `upload:content:dry-run` reports source/delivery audio bytes and immutable package versions without remote writes. `--audio-cache <directory>` overrides the publisher's `reference-content/audio-delivery/cache` default. Target only intended launch families; no format migration authorizes publishing unrelated local content. See [FLAC delivery implementation](../docs/reports/flac-audio-delivery.md).

Arthur requires local testing before production: `content/audio-delivery-review.json` is pending. Non-dry-run uploads are blocked before remote access until the matching profile has accepted status and explicit user evidence. Only record an actual user go-ahead after the local review; automated checks/benchmarks do not accept it. Do not bypass this gate to publish the migration.

## Shared offline modules

| Module | Responsibility |
| --- | --- |
| `content/saved-inputs.ts` | Confined saved-file reads, hashes, pin validation and typed cab-control validation |
| `content/package.ts`, `families.ts`, `verify.ts` | Canonical owner assembly, reconciled publication and closure verification |
| `remaster/railProfiles.ts` | Append rail head/web/foot detail to source glTF quads while retaining original geometry |
| `remaster/meshPrimitives.ts` | Solid members, boxes and UV-fitted trusses |
| `remaster/sourceMeshDetails.ts`, `signalHousing.ts` | Source-fitted rail/facade details and append-only signal casings |
| `remaster/clipMesh.ts`, `overrides.ts`, `immutable.ts` | Mesh clipping, source-bound replacement checks and immutable output publication |
| `remaster/audioLoop.ts`, `prepareAudio.ts` | Offline loop crossfades and WAV preparation |

## Saved package pipelines

The [Island](remaster/README.md), [F route](f-remaster/README.md), [R46](r46-remaster/README.md), [A279](a279-remaster/README.md), [1973 Stock](lt1973-remaster/README.md) and [C341](c341-remaster/README.md) pipelines contain package-specific mappings and source guards. They remain necessary to republish saved content. Their names intentionally identify their scope; they are not arbitrary-route remaster commands.

`content/repair-*`, retirement policies and exact source-recovery modules preserve prior repairs and player selections during later publication. `library/`, `build-content.ts` and migration modules retain legacy curated source-package compatibility. Inspect prerequisites before using these older inputs.

`content/pruneFamily.ts` follows the selected variant documents, declared delivery resources, relative glTF buffers/images, previews and per-variant evidence. It checks source pins and owner boundaries before mutation, keeps retained bytes unchanged, and removes retired records, unreachable assets and stray files. Root authoring-only reports/mappings stay in the private full archive; the published summary lists only retained variants. Generic family assembly preserves explicit variant evidence identities. F family assembly, saved-remaster/ground publication and hosting staging all enforce the same 12-variant policy, including when given an older complete owner.

`hosting/retire-package.ts` verifies the exact old version fingerprint, original objects and Brotli sidecars against production SHA-256/size and saves a complete private recovery copy before deletion is available. Deletion refuses the active version, changed archive/remote objects or a concurrently changed catalog. It removes only the exact archived prefix and supports resuming a partial deletion. Superseded CDN entries may expire under the accepted policy: content-hashed version URLs isolate the new package, so purge is optional for publication correctness. No application deployment is needed. Offline R2 requests have bounded connection/request/socket timeouts and retain their normal retry and readback checks.

Put reusable commands here with explicit inputs, bounded checks and documented outputs. Keep captures and generated assets in ignored evidence/candidate directories. Remove temporary experiment or activation scripts after extracting useful logic and recording the outcome; do not retain executable scripts as the only record of a source decision.

The complete retained/moved/deleted inventory is recorded in the [script audit](../docs/reports/script-tooling-audit.md).
