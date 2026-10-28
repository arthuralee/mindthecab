# Native FLAC delivery implementation

Recorded 27 October 2026 after Arthur authorized implementation of the tested FLAC option. New hosting publications now encode **every audio file as native 16-bit FLAC**, with no WAV/MP3 fallback for small files. The player continues to use ordinary `fetch`/`decodeAudioData` and stable recording IDs/source names. No source-specific runtime format logic, custom decoder or sound selection change was added.

## Master and delivery boundary

Canonical `public/content/` packages and private saved recovery/remaster candidates retain their exact master bytes. This is deliberate: existing authoring publishers rely on pinned original manifests, recordings and approval evidence. `build:audio-delivery` produces a new complete playable public root; it must not be activated over those masters. Hosting automatically applies this final transformation after source reconciliation, approved repairs and retirement pruning, then fingerprints/uploads only the new delivery tree. Thus later source/remaster publication cannot ship WAV again through the normal release path, without invalidating its saved authoring guards.

The shared worker/preview/uploader HTTP type helper serves `audio/flac`. It retains HTTP range, HEAD, ETag and legacy-version behavior. No general-purpose HTTP compression is applied to FLAC. The hosted application build still excludes the master library; do not deploy a normal Vite `dist/content/` copy as release content.

`tools/content/flac-delivery.ts` verifies owner/input pins and confines their paths, rejects in-place/existing output or nested cache paths, invokes the source-hash-bound immutable cache, rewrites audio and dependent runtime JSON references, and recalculates bytes, digests and owner build identities. JSON/glTF graphs retain family-local closure; unchanged graphics, operating data and approval/import evidence remain exact. Changed owners pin `AUDIO-DELIVERY.json` and declare optional `audioDelivery: {profile: "flac16-v1", reportUrl}` without a schema-version bump. Corrupt cache entries or concurrent source changes fail instead of overwriting saved inputs or muting/substituting sounds. Existing schema readers remain compatible.

`tools/audio/prepare_flac.py` reuses `benchmark_audio.py`'s independently checked conversion: reference FLAC level 8 with encoder verification and independent PCM roundtrip, original rate/channels/frames, nearest-even 16-bit rounding and recorded minimum headroom adjustment. Existing 16-bit FLAC is retained byte-for-byte. Eight-bit PCM is promoted exactly. Higher-precision/float/lossy-source normalization and small gain changes retain the qualifications in the [benchmark](flac-audio-benchmark.md); FLAC compression is lossless against its supplied integer samples, not a claim that all source floating-point samples are unchanged. Private cache profile `flac16-v1` is immutable and versioned; original recording identities/paths/hashes and train playback gain/roles are retained.

## Current complete-library result

The newer F source repairs/pruning mean these counts supersede the earlier dated size benchmark:

- 15 owners, 40 variants, 109 authored launches; all package closures verify.
- 513 delivered FLAC files. Audio **199,352,626 → 121,351,553 bytes**, saving **78,001,073 bytes / 39.1272%**.
- Chrome 156.0.8078.49, Firefox 157.0 and Playwright WebKit 27.2 each decoded **513/513** final files successfully, at native sample rates and 48 kHz, including one-frame silence.
- Semantic comparison verified 1,640 recording bindings retain their asset IDs, source paths/hashes, dependencies and prior import conversion records; every route service's non-asset fields remain identical. All 30 train/panel documents, 121 explicit evidence files and 9,146 non-audio non-JSON files remain byte-exact. Graphics JSON/glTF and evidence identity checks also passed. Catalog bytes are unchanged. Current F Automatic correction source hashes/anchors pass the independent hosting guard.

Private complete output and evidence: `reference-content/audio-delivery/build-2026-10-27/`, including `audio-delivery-build.json`, `semantic-verification.json` and `browser-decode.json`. Source owner/catalog hashes were rechecked against this build after the other verification steps and still matched. No real recording, imported package binary or private cache artifact is committed.

The shared workspace subsequently gained three Piccadilly remastered route variants. The user-facing local review was refreshed from the current masters into **`reference-content/audio-delivery/local-review-2026-10-27/`**, preserving all 16 owners, 43 variants and 112 authored launches. Its audio totals **204,225,087 → 123,674,781 bytes**. All **535/535** final files passed Chrome, Firefox and WebKit decoding again (`browser-decode.json` in this directory). The builder now enforces train/panel byte equality, service non-asset equality and recording/asset identity preservation on every build, so these guarantees also apply to the newly added services. This is the complete isolated tree to serve for Arthur's review; no newer live catalog is overwritten by an older delivery stage.

## Development fixture and checks

The repository-owned fixture now uses four tiny saved FLAC tones, pinned in `fixtures/development-source/plan.json`. Their decoded PCM is identical to the previous synthesized WAVs; the Node-only fixture builder checks FLAC STREAMINFO and PCM MD5 against freshly synthesized tone samples before copying the saved input. Normal cloud setup, rebuilding and fixture testing require no external encoder, Python, private media or credentials. The complete saved fixture is **79,372 bytes**. Its source role/provenance names remain `.wav`, demonstrating the same binding/transport separation as real packages. These small repository-owned binaries are the explicit fixture exception to the no-content-binaries rule.

Verification performed:

- `npm run typecheck` passed.
- Fixture integrity/reproducibility and complete fixed-step driving passed; normal player browser checks passed with FLAC-only source fixture and separately with the final rewritten delivery fixture (82,371 bytes including delivery provenance). Tests exercised audio loading, running output, horn, ordinary controls and pause/navigation. Driving screenshot inspected; no art/renderer changes. The pinned Chromium shell was absent, so the documented `BROWSER_EXECUTABLE` override selected installed Chrome. Evidence: `test-results/content-service-coqLFJ/` and `test-results/content-service-O17pWk/`.
- The full suite passed **540 tests / 114 files** with `npm test -- --maxWorkers=2`. An initial unconstrained run had one unrelated LT1973 five-second timeout; that test passed alone before the bounded full run. Focused FLAC graph/cache/concurrency, fixture, hosting, HTTP, family-pruning and preview tests passed again after final path/cache guards.
- Four Python integration tests passed, including exact PCM FLAC roundtrips, explicit rounding/headroom, preserved sources, immutable cache reuse/corruption rejection and the retained codec/listening comparison tooling.
- `npm run build:hosted` passed; only its existing large-chunk advisory remains.
- Complete final-file browser decoding and semantic checks are listed above. Playwright WebKit is engine coverage, not a real Safari/iPhone device test; native Safari/iPhone listening/smoke review remains a release check. No listening acceptance was invented.

## Publication preparation

Arthur explicitly requested local user testing before any production action. `content/audio-delivery-review.json` is therefore **awaiting-local-user-review**. The hosting CLI refuses non-dry-run uploads before any remote operation until the matching profile has explicit accepted user evidence. Do not automatically promote this record from automated tests or format benchmarks. The implementation is available locally; production release waits for Arthur's go-ahead.

A dry run selecting the currently published Island/A246, F/R46 and Taipei/C341 families passed the real final hosting path and current F correction guard. Its six owners retain all 18 family variants while selecting only the three requested sample launches for the dry-run catalog. Their audio totals **112,423,882 → 81,594,946 bytes**; a future targeted publication must still merge the latest remote catalog and preserve every existing offering/default. The normal publisher retains its source/catalog conditional guards and object readback before catalog switching.

Dry-run delivery root: `/var/folders/gh/4zs886pd5n12tks5phn9s0700000gn/T/mtr-hosting-flac-fgbFqD/public`; 8,389 upload objects including metadata compression sidecars, 624,502,853 bytes total. No remote write, worker deployment, catalog switch or old-object deletion was performed. Production remains on its prior package versions until publication and the worker MIME update are deployed. The dry run is reviewable preparation, not authorization to publish unrelated local families.

No one-off scripts or preview launchers were retained. Encoder raw-PCM temporaries were removed automatically; all browser/preview processes started by automated checks closed. A separate local preview will be left running specifically for Arthur's requested review, then stopped when he finishes. Saved outputs, source-bound cache/provenance and the private previous-fixture backup remain as reproducible evidence/recovery data. Future commands and dependencies are documented in [the tool guide](../../tools/README.md#shipping-audio).
