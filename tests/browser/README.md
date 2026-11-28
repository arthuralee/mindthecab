# Browser regression and review tools

Use a running development server (`npm run dev`) and an installed Chrome executable. Set `BASE_URL` to the server; `BROWSER_EXECUTABLE` overrides the default macOS Google Chrome path. Every script launches an isolated context. Visual captures should use a visible foreground renderer; audio capture is separate from performance measurement.

## Fast checkout verification

`npm run test:fixture` runs the small saved-library integrity/reproducibility and complete fixed-step driving tests, then starts an isolated server and checks the normal browser player. It saves screenshots and a JSON report in a fresh ignored `test-results/` directory and closes its server/browser. Install only the pinned headless shell with `npx playwright install --with-deps --only-shell chromium`. This path uses [chromium.mjs](chromium.mjs), which defaults to Playwright's bundled browser on Linux/macOS and accepts `BROWSER_EXECUTABLE` as an override.

The reusable browser command accepts a complete saved public root (with a three-stop service, saved cab and lighting zone) and optional **new** evidence directory:

```sh
node --import tsx tests/browser/content-service.mjs fixtures/development
```

It checks library selection, startup, traction/door interlock, movement, horn, cab response, pause/resume with an in-flight sound (frozen audio clock, preserved voice, natural completion without replay), terminal station navigation/dwell, tunnel rendering and eviction of earlier placements. It rejects external network dependencies and resource/runtime/audio errors. Full-route fixed-step driving and bounded browser UI checks are distinct evidence; screenshots do not establish visual/listening approval. See [cloud development](../../docs/cloud-development.md).

## Reusable review tools

`node --import tsx tests/browser/route-precision.mjs` runs an isolated real-WebGL regression against the actual route-engine factory. It compares near-origin rendering with identical frozen/instanced opaque surfaces and a spotlight at 68.7 km and 1,000 km, including 10 cm camera movement. Its legacy control records precision loss; the corrected path must match the reference within the saved pixel tolerances. It saves `test-results/route-precision-*/report.json`, closes its browser/server and removes its temporary harness. This checks coordinate precision, not arbitrary coplanar imported geometry or every route's visual acceptance.

```sh
# Capture any retained service at matching distances. Output must be a fresh directory.
BASE_URL=http://127.0.0.1:5173 node tools/ui/capture-route.mjs island-line-full-remastered-a246-remastered 317.5,700 reference-content/evidence/my-review

# Capture actual audio for one service through its first arrival.
SERVICE_ID=island-line-full-remastered-a246-remastered node tests/browser/capture-service-audio.mjs

# Capture explicit station/approach calls through the normal loader and audio player.
BASE_URL=http://127.0.0.1:4192 EVIDENCE_DIR=<fresh-directory> node tests/browser/capture-service-audio.mjs --cues <cue-plan.json>

# Check that delivery hold/resume preserves in-flight announcements.
SERVICE_ID=island-line-full-remastered-a246-remastered node tests/browser/audio-delivery-hold.mjs

# Measure any saved capture; ffmpeg is required. --loop <saved.wav> may be repeated.
python3 tools/audio/analyze-captures.py reference-content/evidence/my-audio/service.webm --output reference-content/evidence/my-audio/metrics.json

# Decode saved FLAC/Opus candidates. --variant selects an Opus bitrate.
node tests/browser/check-audio-decode.mjs <benchmark-report.json> <new-result.json> chrome firefox webkit [--variant=96]

# Verify the actual final packages from a FLAC delivery build.
node tests/browser/check-audio-decode.mjs <delivery-root>/audio-delivery-build.json <new-result.json> chrome firefox webkit
```

`capture-route.mjs` accepts a service ID, comma-separated distances and an optional new evidence directory. It checks the exact rendered distance, completed loading and fresh frames before saving screenshots and a JSON report. `HEADLESS=1` is available for mechanical checks; viewport defaults to 1440×900 and can be set with `VIEWPORT_WIDTH`/`VIEWPORT_HEIGHT`. Run twice at identical positions/frame sizes against separately served source/candidate stages for before/after evidence. Retired source services require their deliberately restored private stage.

`CAPTURE_CAB=0|1` and `CAPTURE_HUD=0|1` select explicit matching-view visibility (both default `1`). `CAPTURE_PROFILE=1` also runs the existing ten-second inspector profiler at each distance and saves `performanceSample`; it requires a visible browser and rejects a backgrounded sample. Run source and candidate sequentially at matching viewport/distance/visibility, without simultaneous audio capture. This is a static local sample, not a GPU, network-startup or complete-driving measurement.

`CAPTURE_CLEAN=1` additionally saves `*-clean.png` after temporarily hiding only the inspector controls/header with capture-side CSS. The ordinary evidence image and report are retained, the world/camera are unchanged, and the style is removed immediately. It does not add a runtime appearance mode.

For foreground profiling in the in-app browser, open the ordinary route inspector (`?service=<id>&inspect=route&at=<distance>&cab=1&hud=1`), wait for Ready, and click **Measure performance**. Keep the tab visible for the ten-second sample. The displayed JSON separates frame intervals, synchronous render work, Babylon active-mesh evaluation and draw submission, draw calls, resident meshes, and loading work. Scene instrumentation is enabled only during the sample. Repeat at the same distance and canvas size; a backgrounded sample is flagged. A static inspector sample excludes driving physics/audio and does not measure GPU execution time or prove performance on a different device. Material-group counts from package inspection are optimization estimates, not measured speedups.

The route scanner frames the selected service's scenario start and stops with a 250 m approach/departure margin, clipped to available track geometry. It preserves absolute source chainage; large unused lead-ins and continuations do not occupy the timeline. Saved `at` positions outside that service window clamp to its edge. This changes inspection bounds only, not route geometry, operational positions or normal driving.

`capture-service-audio.mjs` accepts `SERVICE_ID`, optional `COMPARE_SERVICE_ID`, `EVIDENCE_DIR` and `MAX_TICKS` (default 15000). Two-service comparison requires identical tick-addressed simulation/command hashes. Both are captured in the same run; no earlier recording is silently reused. It records actual TrainAudio in real time until 22 seconds after first arrival, or the tick bound; a missing arrival fails the check. A single capture makes no comparison claim. The scripts use the existing source recordings and never author replacements. Choose a fresh evidence directory for each run.

Optional `--cues <plan.json>` instead takes an explicit JSON array of `{serviceId,role,cueId?|stopId?,sourceSha256,deliverySha256,durationSeconds}`. Roles are `approach`, `arrival`, `departure`; durations are bounded to 60 seconds. It loads each normal session including launch overrides, verifies the selected asset's source identity and actual fetched bytes, sends the corresponding event to the ordinary `TrainAudio`, checks exactly one play, and records the full call. It is targeted playback evidence, not a simulation-trigger/whole-route driving test or human listening acceptance. This mode does not use `MAX_TICKS` or compare different services' replay hashes. Both modes close their browser; stop a separately started preview server after review.

Cue captures also compare the planned duration with the decoded complete file, then wait on the audio clock for natural completion. Startup/resume latency can leave that clock behind wall time; a wall-clock delay alone could truncate the first recording. Each saved cue records its start/end audio times and `naturallyCompleted` status. A stalled clock or live one-shot after the bound fails the capture.

The analyzer accepts one or more capture paths, optional repeated `--loop` paths and a required new `--output` report. It checks finite samples, full-scale counts, RMS, stereo silence and optional loop endpoint jumps. `--cues <json>` supplies a JSON array of `{ "label": "departure", "sourceStartSeconds": 10, "durationSeconds": 5 }` to export review WAV excerpts. No route IDs, train owners or fixed milestone cue timings are assumed. Metrics do not establish perceptual quality.

`check-audio-decode.mjs` verifies saved candidate hashes, serves each format's MIME type on its own temporary localhost-only server, and tests actual `decodeAudioData` at the encoded native rate and 48 kHz. `--variant=96` selects that bitrate; otherwise it checks the highest saved level. It checks native frame counts, channels, finite samples and resampled duration. It uses installed Chrome (`BROWSER_EXECUTABLE` overrides); Firefox/WebKit use Playwright installations, optionally located with `PLAYWRIGHT_BROWSERS_PATH`. Optional `safari` uses installed `/usr/bin/safaridriver` through WebDriver and requires Safari's existing Allow Remote Automation setting; it never changes that setting. Its output must be new, missing browsers/errors fail the command, and its server/browser/driver processes close after testing. Playwright WebKit is engine coverage, not a real Safari/iOS-device test. Decoding is separate from playback, listening and package loading. See the [FLAC benchmark](../../docs/reports/flac-audio-benchmark.md), [Opus comparison](../../docs/reports/opus-audio-comparison.md) and [offline command](../../tools/README.md).

## Retained regression coverage

`node --import tsx tests/browser/preview-cache.mjs [saved-public-root]` defaults to the development fixture. It checks that every optimizer chunk points to an existing file and lazy shader URLs carry a dependency version, then holds a real Babylon PBR shader import while a second automatic preview starts and forcibly reoptimizes. The original page must finish loading and play. Both previews must leave the normal app cache unchanged, use different cache directories, preserve their caches on internal restart, and remove temporary caches on close. It saves screenshots/report under a fresh `test-results/preview-cache-*/` directory.

`node --import tsx tests/browser/session-loading.mjs [saved-public-root]` defaults to the development fixture and starts/closes its own isolated preview. It holds metadata indefinitely, checks the pending stage and recovery controls after 15 seconds without progress, retries the same selection, then holds sound after scenery finishes and verifies that a slow load can still complete. Browser-clock advancement avoids a real 15-second wait; screenshots and a report are saved under a fresh `test-results/session-loading-*/` directory.

`BASE_URL=<preview> node tests/browser/review-content-services.mjs <review-plan.json> <fresh-evidence-directory>` reviews explicit saved-library launches. The JSON array selects `{serviceId,cabFormat?,drive?,powerNotches?,driveSeconds?,inspectMeters?}`. `driveSeconds` optionally holds ordinary power for 0–30 seconds after reaching 1 m/s, before emergency braking. `fromLibrary:true` additionally requires explicit `familyId`/`routeId` and uses the ordinary family/route/train selectors. It checks runtime, resource and audio errors; driving checks real displacement and pressure response. Normalized-cab comparisons read the actual transparent cab canvas so moving scenery cannot make a static instrument pass. Screenshots/reports are evidence, not full-route or listening acceptance. Content choices belong in the supplied plan.

| Area | Scripts |
| --- | --- |
| Library grouping, labels, layout and remembered selection | `library-*.mjs` |
| Startup, keyboard, orientation, signal/focus-pause settings and HUD | `player-*.mjs` (including `player-focus-pause.mjs` for saved focus behavior) |
| Station jumps and large-family streaming | `station-jump.mjs`, `station-jump-f-line.mjs` |
| Route scanning, failure/retry and visibility | `route-scanner*.mjs`, `visibility.mjs` |
| Slow-frame recovery and F streaming profile | `frame-stall.mjs`, `f-line-stalls.mjs` |
| Synthetic driving | `synthetic-service.mjs` (`SMOKE_ONLY=1` for bounded interactions) |
| Cab exposure, controls and retained formations | `cab-*.mjs`, `saved-cab.mjs`, `a279-framing.mjs`, `r46-photo.mjs`, `r46-configurations.mjs` |
| Source-bound package checks | `piccadilly-*.mjs`, `island-screen-doors.mjs`, `sheung-wan-doors.mjs` |

Package-specific checks retain their explicit source/layout expectations. They are regression checks for those packages, not conversion tools for arbitrary content. General loader, source preservation, publication policies and geometry tests run through `npm test`.

`station-jump-f-line.mjs` defaults to Play → pause menu → Stations and checks Jay
Street, West 4th Street, the terminal and a backward jump. It requires completed
scenery loading, advancing simulation, resumed audio and responsive menus. Use
`SERVICE_ID` for an explicit retained F service, `JUMP_STATIONS='name|name'` for an
explicit station list, and `START_FIRST=0` to exercise a jump directly from Start.
`EVIDENCE_DIR` saves initial/arrival reports and captures a stalled report/screenshot
if the dialog or destination scenery times out.

Milestone snapshots, retired short/original service captures and completed one-time retirement/recovery checks were removed in the [script audit](../../docs/reports/script-tooling-audit.md). Their saved measurements remain evidence; use current feature regressions for new changes.

## Separate saved irradiance

`node --import tsx tests/browser/saved-irradiance.mjs` starts/closes an isolated development-fixture preview and bundled Chromium. It checks real WebGL pixels for linear base-colour × irradiance, unchanged legacy combined bakes, and sharp repeating colour under a constant independent lighting UV. No private content is required. `test-results/saved-irradiance-*/report.json` records pixels, shader errors and the software renderer; this is correctness coverage, not GPU-performance evidence. Its temporary Vite test module is removed in `finally`.
