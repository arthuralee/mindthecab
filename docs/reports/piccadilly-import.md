# Piccadilly Line and 1973 Stock import — 25 October 2026

The downloaded route and train are converted to standard original-content packages. Three services are registered in the canonical library under **Piccadilly Line**, paired with the independent **London Underground 1973 Stock** train family. All five source route definitions have saved normalized intermediates; the two configurations declaring `lt1938` remain unavailable until that stock is installed. No train substitution is inferred.

| Source configuration | Source train folder | Service stops | Result |
| --- | --- | ---: | --- |
| Barons Ct to Arnos | lt1973 | 22 | Playable experimental original |
| Barons Ct to Arnos Peak | lt1973 | 22 | Playable experimental original, including spatial crowd audio |
| Barons Ct to Wood Green | lt1973 | 21 | Playable experimental original, including the final Wood Green Siding stop |
| Barons Ct to Arnos 38ts | lt1938 | 22 | Converted; required train missing |
| Barons Ct to Arnos Weedkill | lt1938 | 2 | Converted; required train missing |

## Inputs and provenance

- `~/Downloads/Piccadily Line.zip`: SHA-256 `2d5424ed8d89d0f8a10f13ee0902a4a7a8abca4aa6905f0b888be4c66b13e110`.
- `~/Downloads/LT1973.zip`: SHA-256 `7c5c7f177b25dcd5b03a1fda2bcfa3d338759cbcf621eb0265b0a2d6126fcc8f`.

The extraction retained 1,547 original files, with per-entry hashes and archive-to-library paths in `reference-content/piccadilly-import/archives.json`. The batch is saved under `reference-content/piccadilly-import/{library,converted,reports,evidence}`. Its final audit checks 1,116 generated files, unchanged sources and complete asset references. The combined installed audit checks 19,280 source files, 12,891 generated files, 69 route results and 15 train results.

The complete source extent is retained: declared chainage 0–99,010 m, normalized to the final 25 m block ending at 99,025 m. Driving begins at the authored Baron's Court stop at 68,294 m. Arnos Grove is at 88,496 m; Wood Green Siding is at 86,350 m. Unnamed forced-red control points retain source evidence and are not invented passenger calls.

The source train declares three motor cars and four trailers, totaling 156,000 kg. These authored values, acceleration curves, delays and brake parameters are retained rather than altered to match an assumed formation. The train conversion includes 75 source media assets and the typed Panel2 cab.

## User decisions and shared support

The user explicitly selected **“Add both kinds of core support”** after the unsupported train format and BVE4 signals were explained. `BVE2000000` now imports with its source header and BVE2 physical-field semantics intact. Static text, binary and MSZIP DirectX meshes are converted offline, including UVs, materials and authored normals. BVE4 signal and glow textures become finite, sparse aspect states, with native upper-bound aspect selection, black transparency, additive glow and its source attenuation metadata.

Mixed `.Section`, `.Signal` and `.Sig` declarations share the source section numbering. A full driving replay exposed the Wood Green platform monitor's dependency on the distant legacy signal-created section; the adapter now binds it to the actual clear section instead of manufacturing a permanent stop indication.

The user separately selected **“Add spatial audio support too”** for the Peak configuration's `.Doppler piccadilly.line\\sta_busy.wav;0;0` at line 599. Its original recording is retained as a world-fixed looping ambient source at 74,300 m, with the native 15 m reference radius. Browser playback uses distance attenuation, positional panning and listener-velocity Doppler pitch. Pause/reset clean up its voices. This recording is not replaced with a one-shot announcement or omitted.

## Packages and publication

- `public/content/routes/piccadilly-line/manifest.json`: schema-2 route family, three playable variants.
- `public/content/trains/lt1973/manifest.json`: schema-2 independent train family, variant `train-lt1973`.
- `public/content/catalog.json`: retains the 256 prior launches and adds three, for 259 authored launches. Compatible remastered-train combinations may also be derived at runtime.

Each published variant contains pinned `IMPORT-REPORT.md` and `IMPORT-REPORT.json`. The two missing-stock configurations remain visible as unsupported catalog entries with the exact required folder. The family tree is staged and verified before activation; recoverable snapshots are retained privately. Final preservation evidence confirms every pre-existing owner manifest and launch record is unchanged.

`tools/bulk/append.ts <audited-batch-root>` merges an independently verified batch into the saved source/conversion audits without reconverting other installed content. Conflicting saved inputs fail before copying. `--refresh` permits updated generated variants only when their source identity and source bytes match, retaining replaced intermediates in the batch backup. The installed source library is a symlink to `~/Downloads/bve`; adding the new source folders required sandbox escalation, which was approved.

`publishBulk({convertedRoot, reportDirectory, incremental:true})` publishes that saved batch and reconciles its route entries while retaining unrelated bulk launches, family bytes and authored descriptions. Updates to a usable shared train retain existing route pairings; a newly blocked train revokes affected bulk launches. Ordinary full-library publication keeps its existing reconciliation behavior. Family grouping and exact source-folder matching are deterministic.

## Compatibility and acceptance

The existing authorized recovery policy applies to missing/malformed optional scenery and recordings. The route has optional malformed rail/scenery meshes and initially omitted a compressed station cue; omissions remain itemized in its reports. The valid Knightsbridge IMA ADPCM recording was subsequently decoded to PCM and restored in all three services; see [announcement recovery](piccadilly-announcement-recovery.md). Source cab artwork and valid instruments are retained. Native `OS_Ats1.dll` behavior, plugin-dependent lamps, rain and wipers remain unimplemented under the previously authorized training-safety fallback. Plugin beacons retain source metadata and available trackside meshes; no DLL executes. Ahead sections use the existing single-player clear-section model. Browser lighting, cab projection, audio mixing and pneumatic aggregation retain the project's disclosed compatibility limits.

This is mechanical original-content conversion. No creative generation or remastering occurred. Browser operation and integrity checks do not establish native plugin equivalence or listening/release approval.

## Verification

- Production build and TypeScript validation pass.
- All 80 focused import, mesh, signal, audio, publication and family tests pass. The full suite run returned 303 passing tests and two stale saved-library expectations: `library.test.ts` assumes the earlier exact train inventory, and `train-compatibility.test.ts` counts all compatible remastered combinations while expecting only A246 pairings. The existing R46 remaster inventory was already present before this publication. These unrelated expectations were not rewritten as part of this import.
- The canonical verifier checks 259 launches, 16 self-contained owner families, 79 variants and 10,893 pinned files with owner-boundary and hash validation.
- All three complete services pass ordinary-control driving replays with every stop retained, no state teleportation, and a stationary completed state. Source semantics and the real composed package loader are checked independently.
- `tests/browser/piccadilly-import.mjs` launches all three actual packages in Chrome, checks the source cab and audio errors, and saves screenshots. It also plays the actual Peak crowd recording through WebAudio, verifies approach/recession pitch and pause cleanup.

Machine evidence is in `reference-content/piccadilly-import/reports/{verification,publication,preservation,service-verification,canonical-verification}.json` and `reference-content/piccadilly-import/evidence/{browser.json,build.log}`. Browser screenshots are named by stable route ID. Package identities are `route-271185886551b137` (Peak), `route-9b87780711d458fa` (standard), and `route-a368af6e90c8a22e` (Wood Green); launch IDs are `bulk-<route-id>-train-lt1973`.
