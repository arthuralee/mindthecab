# F line station jump freeze

Investigated 25 October 2026 against the live saved content library.

## Reproduction and cause

The full F variant `bulk-route-08e23b193acff69f-train-r46-2014-8-car` has 29,605 scenery placements. At Coney Island its initial window contained 1,173 placements and 143 loaded assets. Selecting **Stations → West 4th Street** blocked the browser inside the click for longer than the 30-second reproduction timeout. The existing station browser check exercised only the three-stop Island Line checkpoint.

A Chrome debugger interrupt during the hang showed this stack:

`SceneryWindow.update → remove → node.dispose → mesh.dispose → light.includedOnlyMeshes.splice → light._resyncMeshes → mesh._resyncLightSource`.

The renderer populated Babylon's `includedOnlyMeshes` with the initial scene's meshes. Babylon hooks mutations of that array: disposing each listed mesh removes it and rescans all remaining scene meshes for lighting. A station jump disposes a large window synchronously, multiplying those scene-wide scans. Saved PBR scenery additionally reassigned a shared mutable mesh array to multiple lights, installing repeated mutation hooks as placements loaded.

## Change

The renderer now classifies saved PBR scenery with a dedicated light layer bit. The legacy light excludes that bit; the saved daylight lights include it. Source meshes retain the normal light layer, and tagged saved meshes retain their camera-visible bits. Saved instances and their source meshes both receive the tag. This removes the lighting membership arrays and their disposal rescans while preserving the intended light separation for newly streamed scenery.

Route, train, timetable and asset packages are unchanged by this fix. Long jumps still fetch destination scenery through the existing delivery hold. The existing slow-frame safeguard can open the pause menu while software WebGL compiles or renders the newly loaded scene; that menu remains interactive.

## Verification

- The original reproduction's click returned in about 1.45 seconds after the fix; the station loading dialog closed in about 4.28 seconds. These are local observations, not performance budgets for other hardware or routes.
- Two NullEngine regression tests verify source/PBR/instance light separation and camera visibility, and verify that disposing 100 mixed scenery meshes causes no light resync calls on a retained mesh.
- The focused scenery-lighting, scenery-window and service suite passed: 25 tests. Typechecking and the production build passed.
- The existing Island Line station-jump browser test passed, including station state, forward/backward jumps, shortcut isolation and menu navigation.
- The full F browser regression passed all three jumps: West 4th Street (3.00 seconds to close the dialog), 179th Street (4.60 seconds), and backward to Coney Island (1.99 seconds). Each destination finished streaming without delivery/session errors, preserved stopped arrival state, and allowed subsequent station/pause menu navigation.
- The full test run passed 388 tests and failed one unrelated remaster-publication assertion (`tests/library-remastered.test.ts:41`): concurrent train-retirement work changed the original launch's train ID from `a246` to `a246-remastered`. A direct rerun reproduced that assertion independently of the renderer.

The full F browser regression is `tests/browser/station-jump-f-line.mjs`. It exercises West 4th Street, 179th Street and a backward return to Coney Island; requires complete destination streaming; checks stopped arrival state, delivery/session errors and responsive menu navigation. Its local screenshots and timing results are saved under ignored `reference-content/evidence/station-jump-f-line/`.

## Jay Street loading hold, 23 November 2026

Arthur reported that skipping to Jay Street after Play, through the pause menu,
left the F service stuck after loading on both localhost and production. This
exposes a separate problem from the disposal/light-membership issue above.

The Kings Highway → 179th Street Automatic service reproduces a long destination
delivery hold. The in-app local and production sessions eventually recover, but
the bounded software-rendered regression times out after 120 seconds at Jay Street:
944 active placements, 100 resident assets, 38 pending assets, delivery not ready,
simulation frozen at the arrival time, audio held/suspended and no resource or
runtime errors. Its partial scene contains 32,711 meshes. Recorded scene rendering
consumes 37.5 seconds of CPU work across 229 frames, in addition to asset import
and GPU costs. Rendering incomplete destination scenes competes with the work
needed to finish loading; this evidence does not establish an actual deadlock.

The ordinary player's delivery hold now follows the existing route-scanner
behavior: it continues updating scenery, loading UI and audio hold state, while
drawing the 3D scene only when visible scenery is ready. A station jump also
omits its immediate partial-scene draw. The canvas preserves its last complete
frame until the destination is drawable. Simulation and audio retain their
existing freeze/resume contract. There are no route-specific branches or content
changes.

The first fixed browser run completes Jay Street, West 4th Street and the backward
return to Kings Highway, including all pending scenery and responsive menus.
Their station-dialog closure times are 5.65, 4.39 and 3.64 seconds respectively;
those measure the dialog, not complete scenery loading. The strengthened retained
regression defaults to Play → pause menu → Stations and additionally checks
advancing simulation ticks, running audio and a cleared delivery hold. Explicit
service/station inputs and a direct-from-Start mode are documented in the browser
guide. Initial, arrival and failed-loading diagnostics are retained separately.

The stronger check exposed the actual post-loading freeze as well. After every
asset had loaded, the simulation remained at tick 99,180 / 1653 seconds for another
30 seconds despite `paused: false`, running audio, a cleared delivery hold and
no errors. Ninety frames were discarded; p95 frame time was 835.8 ms on software
WebGL. The fixed-step runner discarded **every** frame longer than 250 ms, so
sustained rendering below four frames per second could starve physics forever.
This is distinct from an explicit pause and is reproducible without route data:
five one-second frame intervals previously advanced zero simulation ticks.

Slow frames now admit a bounded 100 ms budget (six unchanged 1/60-second physics
steps) and discard the remaining wall time and old accumulator. The game keeps
making progress under sustained slow rendering without accumulating a large
catch-up jump. Explicit pause/completion, visibility handling and scenery delivery
holds remain authoritative. The flight recorder now counts only the discarded
remainder. This restores liveness; it does not promise higher rendering FPS.

Ninety-two focused simulation, service/replay, performance recording,
scenery-window, lighting and audio lifecycle tests, typechecking and the hosted
build pass. The new sustained-slow-frame unit test fails against the preceding
runner and passes after the correction. Private reproduction and recovery evidence
is under `test-results/f-station-jump-2026-11-23/`; it includes both failed baselines,
matching in-app diagnostics, fixed-run results and frozen application candidates.

The final strengthened Play → pause menu → Jay Street check passes with both fixes:
the dialog closes in 5.15 seconds, complete scenery finishes in 15.74 seconds,
and ticks advance from 99,192 at readiness to 99,233 in the resumed sample.
Audio is running, delivery is released, all 1,049 placements are resident and
there are no pending assets or runtime/audio failures. These are bounded local
software-renderer observations, not a controlled hardware speedup claim. The
earlier rendering-only check failed this stronger liveness assertion despite
finishing asset delivery; both corrections are necessary for the reported case.

Fixture integrity/full fixed-step driving and the committed browser fixture check
also pass (`test-results/content-service-XHGiRy/`); driving and arrival screenshots
were inspected. The unrelated local Settings test changes were preserved and
the temporary committed-test launcher was removed. The user's normal 5173 server
and other agents' preview servers and authoring files were left intact.

Production Worker `328ecbc9-67c7-4bc1-a98c-5abe4dff4abc` replaces
`5b312ffa-db39-453a-acfe-c53e4063240f`. The frozen `release-final/` retains all
101 preceding non-index resources, and all 132 released application files verify
over production HTTP. The catalog remains byte-exact at
`1d6e905b04a4b99b4b8deb15e82d6d832ccebeb7a92efea9a2d1488de8f03701`;
there was no content upload or package-pointer change. The preceding Worker and
saved index/asset graph remain available for application rollback.

The live in-app browser follows Play → pause menu → Stations → Jay Street. The
post-jump report shows ready scenery, zero pending assets, running audio, no hold,
unpaused simulation and tick 99,449. A later control report reaches tick 101,028 /
1683.8 seconds with empty errors. After the dwell, door closure and P1/B0 traction
work: the HUD changes to York Street with closed doors and 0.3 km/h movement.
This is a bounded arrival/departure check, not a full F timetable run. The final
diagnostic read was interrupted when the browser tab became unavailable; the
saved pre-departure reports and observed departure HUD establish the checks above.

The existing rendering-stall browser check also passes on the synthetic service
and Island Line with deliberate 350, 750 and 1500 ms stalls. Each recovery makes
bounded forward progress, with no steps during the blocked task, no automatic
player pause, and preserved explicit pause and blur behavior. Its former
cross-CDP `<15 ticks` assertion was replaced by a single-task/two-RAF sample and
the new policy's maximum 21-step budget (six stalled-frame steps plus fifteen
normal-frame steps). The synthetic and Island recovery samples stay within that
budget. Evidence is `frame-stall-final/` under the same private release directory.
