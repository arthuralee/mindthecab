# F line slow frames and repeated pausing

25 October 2026. Runtime fixes; no saved route, train, geometry, timetable or recording files were republished.

## Findings

The user's open full F service (`bulk-route-08e23b193acff69f-train-r46-2014-8-car`) was near Delancey Street at 19,000 m. Its report showed roughly 43 ms p95 frames, a 2.34-second streaming frame, 45,613 scene meshes and no delivery/session errors. Both client render loops and the shared fixed-step runner independently paused on any frame longer than 250 ms. That made a transient hitch require manual intervention repeatedly.

The normal imported render loop also constructed the complete world resource report every frame just to check the pending asset count. Every 250 ms it generated another report, sorted growing frame histories and replaced the hidden developer JSON. Some frame histories were unbounded, so their memory and sorting cost could grow with session length.

Profiling scenery preparation found repeated whole-scene material dirty scans while Babylon cloned individual signal glow materials. The loader immediately instantiated every placement for a newly completed asset in the same promise continuation. Static scenery descendants also recomputed their world matrices during rendering.

## Changes

- `e125488`: discard frames above 250 ms from the physics accumulator without dispatching a player pause. The next normal frame advances normally; no stalled time is replayed. Manual, focus-loss and hidden-tab pauses remain explicit.
- `3a64e67`: use fixed-capacity frame histories, a cheap delivery status query, and a bounded local flight recorder. Generate developer JSON only while its panel is open, at most once per second. Counts/maxima cover the recording; p95 values use the latest 3,600 samples per category.
- Limit scenery placement work to a six-millisecond budget per update, yielding between startup batches. A single placement can exceed the budget; it is never split halfway or omitted. Hold simulation readiness until required visible placements exist. Preserve retryable placement failures and discard unfinished work when the requested window changes.
- Keep Babylon's full material/plugin clone path while suppressing dirty scans for the synchronous construction of an unbound glow material. Restore the previous dirty flag in `finally`. This deliberately uses Babylon 8.56.2's internal `_forceBlockMaterialDirtyMechanism`; its normal public unblock setter would dirty every existing material. Regression tests cover copied properties/plugins, independent alpha, absence of unrelated mesh scans, failure cleanup and preservation of an existing block. Recheck this dependency behavior when upgrading Babylon.
- Freeze static placement transforms, excluding bound platform-door subtrees so those animations still move.

## Verification

The final browser run started at East Broadway, waited for its authored dwell, drove 651.65 m through multiple streaming windows and collected 90 one-second samples. It injected three 750 ms main-thread stalls. No sample was paused, no pause transition was recorded, and no delivery/session/page error occurred. Thirteen long frames were discarded, including injected stalls; the simulation continued. Explicit pause/resume still held time and position correctly afterward. The train eventually stopped under the existing source safety intervention after passing the Delancey stop; this is a bounded performance exercise, not a completed service or operational acceptance test.

The intermediate drive and final drive each created 3,069 scenery placements along the same path:

| Synchronous placement work | Before clone optimization | Final |
| --- | ---: | ---: |
| Total | 37,019 ms | 1,465 ms |
| Largest placement | 517.5 ms | 15.2 ms |

These local profiled measurements show reduced placement cost, not a universal FPS guarantee. The dense F scene still has up to about 48,000 mesh nodes, and the final run recorded a rendering spike of 1.57 seconds. Asset import durations include async waiting. Some loading/shader/rendering hitches remain possible; they no longer force the player menu open. The headless profiled run is not a replacement for user testing in the normal browser.

Automated checks:

- Fixed-step, bounded diagnostic, lighting, placement, batching/cancellation/retry tests pass.
- `tests/browser/frame-stall.mjs` passes for synthetic and imported players with injected 350/750/1,500 ms stalls, no time catchup, manual pause and focus-loss pause. It also checks recorded reasons and that a closed developer panel generates no reports.
- `tests/browser/f-line-stalls.mjs` passes the drive described above, plus explicit pause/resume after streaming.
- Island Line and full F station-jump browser regressions pass, including forward, terminal and backward jumps, stopped arrival state and menu responsiveness.
- Full suite: 398 passed, one unrelated existing failure in `tests/library-remastered.test.ts:41`, expecting retired train `a246` where publication now selects `a246-remastered`.
- Typechecking and production build pass.

Private evidence is ignored under `reference-content/evidence/frame-stall/` and `reference-content/evidence/f-line-stalls/`. The final drive's report, samples, screenshot and CPU profile are under `f-line-stalls/final/`. Earlier `before.json` is a stationary scene sample; `after.json` is the moving intermediate run used for the placement comparison. Neither is a full-route acceptance result.

## Diagnosing another incident

The recorder starts automatically. Open **Dev → Copy report** after a hitch, or inspect `window.mindthecabDebug.report()` in the console. `performance.slowFrames` correlates frame duration, position, simulation time, pending assets and work in the preceding interval. `performance.phases` contains lifetime call/total/max timings; `slowOperations` retains recent slow operations and asset/placement IDs. Async `assetLoad`/`assetImport` values are elapsed durations, not CPU measurements. `performance.pauses` identifies actual manual/menu, hidden-tab or blur pauses. Record the service ID, position and report before reloading; the local recorder is intentionally bounded and is not persisted or uploaded.
