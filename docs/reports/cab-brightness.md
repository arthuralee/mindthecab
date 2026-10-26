# Source-authored photo-cab brightness

25 October 2026. Arthur requested a simple darker cab in tunnels/covered sections and explicitly authorized the shared importer/renderer implementation after its scope was explained. This is separately authorized core work, rather than an asset-only remaster.

## Behaviour and limits

RW/CSV `Brightness` commands now produce optional service `brightnessEvents` with exact chainage, source line and a 0–1 value corresponding to the native 0–255 range. Equal-value plateau points remain; the last command at a shared chainage wins. Invalid non-finite/out-of-range source values fail import. The loader validates increasing finite positions and bounded values. CSV and shared RW adapter versions advance to record the changed conversion behaviour.

The common 2D cab renderers sample source-distance interpolation and fade local changes with a 180 ms response. Initial views and large inspection/station jumps initialize exposure at their destination. A 35% floor retains readable photographic hardware even for authored zero brightness. Background exposure uses alpha-preserving `source-atop` compositing; physical controller/needle sprites follow exposure, while normalized live lamp and digital speed sprites retain their original rendering. The world canvas and HUD have no brightness filter. Legacy 2D panels also receive background/physical-control shading with pilot lamps kept luminous.

This is approximate exposure for photographic cabs, including the original and photographic-remastered R46. It does not relight scenery, change physical train handling, drive dimensional cab lights, or implement native nighttime texture blending. Routes without events retain their former appearance. Covered stations may be quite bright where the source author supplied a high value; no tunnel geometry or scene-name guessing overrides those values.

## Saved route data and publication

`repair-brightness.ts` restores events from saved conversion IR by exact source SHA-256 and variant identity. It updates only the service presentation metadata and associated import evidence, retaining operation/geometry/audio fields. Fresh imports already contain the same events; family publication runs the idempotent recovery so historical saved inputs cannot silently erase the feature. An identity-header index, invalidated by IR file metadata changes, avoids repeatedly parsing every unrelated route inventory during incremental publication.

The scoped publication updated 41 variants across `nyc-f`, `nyc-f-remastered` and `piccadilly-line`, containing 6,695 authored events. It reproduced the reviewed staged manifests and checked every live catalog/owner hash before activation. Only these three route owners changed; the catalog and all train owners retained their exact hashes. Service comparisons excluding only brightness/report fields verified that geometry, placements, stops, schedules, signals, recordings and scenario data are unchanged. All 256 authored launches remain. Package verification covered 15 owners, 71 saved variants and 10,344 pinned files.

Activation and recoverable previous route owners are in `reference-content/cab-brightness/publication-YjrxWX/`. The backup contains only affected route owners. The staged tree is partial after activation and must not replace or serve as a complete library. No art or sound was regenerated.

## Verification

All 467 tests across 92 files passed. Unit tests cover source order/duplicate positions, plateau/interpolated values, malformed data, legacy defaults, visual fading/seeks/readability floor, CSV normalization, operation preservation, pin refresh, idempotency and stale source identities. Typechecking and the production build passed. The first broad run exposed excessive unrelated IR parsing in incremental publication; the indexed header lookup fixed the overhead and the publication regression plus full suite then passed.

Visible-browser evidence is in `reference-content/evidence/cab-brightness/`. On a full F service with the photographic R46, it inspects outdoor 8800 m, tunnel 9000 m, lit station 9300 m and outdoor return 13200 m, then moves the real route camera across the 8873–8875 m source transition. Read-only diagnostics verify the requested chainage was rendered with advancing frames. The cab paint sample changes from `[92,88,51,255]` outdoors to `[43,41,24,255]` in the tunnel. A lit speed-digit pixel remains exactly `[241,141,183,255]`; window alpha remains zero and world/HUD filters remain `none`. Exposure rises again at the source station and outdoor values. There were no page errors.

This is a visual route-scanner regression with simulation paused and audio off, not a full-service drive or listening review. The run included scenery streaming and is not a controlled before/after performance benchmark. Tests exercise the ordinary shared cab and route renderer; no debug API changes the simulation or brightness values.

Reproduce with `node --import tsx tools/content/publish-brightness.ts` for private staging/verification, adding `--activate` for scoped publication. Run the visible regression with `BASE_URL=<preview-url> node tests/browser/cab-brightness.mjs`. Saved IR and playable packages remain source inputs; this command never reconverts scenery or generates assets.
