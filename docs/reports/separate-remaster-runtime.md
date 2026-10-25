# Independent remaster runtime

Current follow-up: the [three-stop completion](island-complete-remaster.md) replaces the partial sample in the default library package. It retains source left-hand platforms and station artwork, adds per-stop door bindings and extends the lighting/streaming coverage through Admiralty. The earlier sample measurements below are historical.

The library remaster is a separate package and launch, not an appearance flag on the original service:

- Launch: `island-line-remastered-a246-remastered`
- Route: `island-line-remastered`
- Train: `a246-remastered`

The outer schema-2 manifest pins its service, train, panel and schema-3 delivery manifest. Runtime verifies launch identities, matching metadata URLs and hashes, the cab resource and every delivery resource against the outer manifest. Delivery URLs and service assets must remain inside the selected package directory. Escaped metadata URLs are rejected before their bytes are requested.

Appearance now belongs to the loaded package. A selected original ignores `look=remastered` and `look=study`; the independent remaster loads its dimensional cab, delivery and acoustic mix automatically and presents no appearance comparison switch. Explicit no-service `?look=study` and `?look=remastered` checkpoints retain comparison behavior. Island-only authored fixtures recognize only the original A246 launch and the new remaster launch, preserving original A279 behavior.

The route's remastered scenery remains the bounded **390–870 m** sample. Imported continuation outside that area is copied into and streamed from the independent namespace. Handling and audio source data are unchanged.

## Verification

- `tests/session-content.test.ts`: 16 focused tests passed, including delivery byte pinning, conflicting pins, wrong identities/metadata URLs, missing cab/hash, namespace escape rejection and package-owned appearance policy.
- Type checking and production build passed. Parent independently ran 141 tests in 29 files successfully.
- `tests/browser/separate-remaster-session.mjs`: passed in Chrome **156.0.8078.47**, 1280 × 720. Verified route/train/service identities, actual live dimensional cab bindings, no comparison strip, 29 decoded audio buffers, remastered acoustics, source door/brake events and real keyboard departure.
- All **149 content requests** (124 unique URLs) during the remaster session stayed in the new package directory, apart from the catalog request. No `/content/remastered/` or `/content/island-line/` resource was fetched.
- The paused reference camera at **1420 m** loaded actual source continuation: `original/1250-after` and `original/1500-after`, 13 shared source assets. Readiness waits for the delivery position as well as resident/pending state, avoiding an old-camera readiness race.
- The original selected service with a stale `look=remastered` flag remained original, with original route/train identities and no delivery manifest.
- `tests/browser/m4-checkpoints.mjs`: explicit M2 baseline and legacy M3 Original/Remastered same-state comparison passed.

Evidence: `reference-content/evidence/separate-remaster/runtime/results.json`, `remaster-departed.png`, `source-continuation-1420.png`; legacy results remain under `reference-content/evidence/m4/checkpoints/`.

The functional session used immutable package namespace `f283493c6daef7b0e613ae9f`, outer build `7172fdf0bd688b95415d`, delivery build `6d283419acf4f5cc95289507`. A subsequent metadata-only naming cleanup produced namespace `b5cc78a46084b19442338aa8`, outer build `7edda7fa65019fa63d40`; the parent/UI review covers those final player-facing labels. Runtime code did not change between them.

Verified runtime bundle: `assets/importedMain-tzLVfnKb.js`, SHA-256 `36e5629b804979f8b7c54c21afc47703cfd8ed9de2fb89de29f9f9d572dd0bf5`.
