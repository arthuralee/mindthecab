# Island remaster on the shared route runtime

Verified 25 October 2026. Remastering now produces saved route/train content for the same renderer used by original services. This is a mechanical architecture migration of the existing candidate, not new art approval or a new sound design.

## Delivered change

- Removed `src/remaster/` and `src/client/remasteredWorld.ts`. Offline authoring, calibration, mapping, publishing and the historical procedural study now live under `tools/remaster/`. The production bundle contains no study generator or remaster renderer/audio entry point.
- Compiled the installed Island candidate's 15 saved scene glTFs into ordinary route assets and placements. The unchanged continuation remains in the route. Four original placements crossing the opening boundary have their former runtime clipping plane baked into saved triangles, including interpolated UVs and normals.
- Saved the former Island fog, filtering, far clip, station/light-rig settings, 90 paired platform-door bindings and historical acoustic ranges as typed route data. The shared renderer interprets these generic capabilities without route IDs or edition switches. The existing acoustic interpretation still covers only 390–870 m.
- Saved eight explicit A246 cab controls: three needles, controller detents, two indicator materials and two viewport-frame positions. The common dimensional-cab loader animates them independently of scenery.
- Prepared the former 4 ms loop overlap into 14 saved float-PCM WAVs. Input loop files total 2,607,112 bytes; prepared files total 5,206,496 bytes. The browser performs no loop-buffer editing. Train output gain 0.6 belongs to the train; environmental response belongs to the route. Selecting a dimensional cab on an original route no longer activates Island acoustics. Other visual cab packages retain source gain unless their train declares a change.
- Preserved original route operating fields, all train handling fields and 11 one-shot recordings. All 15 saved scene glTFs are byte-identical to the candidate before migration. Original/remastered ownership and train compatibility metadata remain intact.

The normal saved-asset publication paths apply the same offline compilation before family activation. New Island authoring saves its scene/acoustic settings explicitly. Missing/ambiguous bindings and conflicting pins fail migration rather than choosing a substitute. Historical unmigrated scene owners fail with a migration message; they do not load their original appearance silently.

## Publication and verification

The installed migration changed only `routes/island-line-remastered` and `trains/a246-remastered`. It reconciled their live manifest hashes and the catalog before activation. The catalog and unaffected families were retained, including concurrent additions. Recoverable originals and activation details are under ignored `reference-content/runtime-migration/snapshot/` and `activation.json`.

- Full suite: **370 tests in 72 files passed**. The final focused migration, loader, audio, cab and residency checks passed **60 tests**. Typechecking and the production build passed. Saved-output publication is tested with isolated fixtures, including repeated publication without double-processing loops.
- Canonical verification: **259 launches, 17 families, 80 variants and 11,034 pinned files** at this checkpoint. These are dated evidence counts, not test constants.
- Visible Chrome **156.0.8078.47**, **1280 × 720**: matched 445, 650, 1420 and 2270 m views, bounded repeated camera jumps, actual all-three-stop assisted completion, station-specific lighting/doors, cab controls and audio events passed with no browser errors. Island requests stayed within the selected route/train owners plus the catalog.
- Full-drive traversal p95 was **10.7 ms**, maximum recorded traversal streaming frame **48 ms**, with **zero streaming frames over 100 ms**. This was a local, unthrottled development preview, not a fresh network/release-budget certification. The initial failed drive attempt requested assisted driving before audio startup completed; the harness now waits for startup and the corrected run completed.
- Original Island and its independently selected remastered A246 cab both used the shared route renderer. The original route had no remaster lighting/acoustic profile. Final development and production smoke checks passed after shared geometry-hash validation was added.
- Matched browser audio captures used the identical 128.95 s deterministic operating replay (SHA-256 `cec5ecf4f6fc5eceb8af1317482ec943aa847c82ee795ca30b5cf841d78994ee`). Both decoded captures were 128.88 s, with no non-finite samples, full-scale samples or exact-zero runs. Peaks were 0.7383 original and 0.5990 remastered. The delivery-held check preserved the audio clock and in-flight announcement/loop offsets. The analyzer reads canonical train owners and records actual prepared WAV hashes and endpoint joins.

Private evidence: `reference-content/runtime-migration/{before,after,runtime,final-smoke,production-smoke,audio}/`, `semantics.json`, `tests.log`, `build.log` and `library-verification.log`. The production smoke repeats matching views and original/cab isolation; the full drive is recorded separately in `runtime/journey.json`. Older browser checkpoints that require archived combined manifests remain historical; maintained Island, separate-package and audio checks use the shared contracts.

Visual comparison and waveform analysis do not constitute the user's visual, gameplay or listening acceptance. Existing candidate status, source recovery disclosures and operating limitations remain unchanged. Asset binaries and private evidence are intentionally uncommitted.
