# Milestone 1 driving prototype handoff

24 October 2026. Build label: `m1-review-1`. Milestone 1 implementation is complete; user acceptance is pending. Milestone 2 has not started. All implementation code was delegated to three GPT-6.1 Sol subagents. The coordinator reviewed their code, tests, boundaries and reports, reran checks, and independently exercised the browser demo.

Design feedback update: `m1-review-2` adopts a full-screen simulator view, compact objective and instrument overlays, functional sans-serif type, and a smaller start/pause panel, based on Train Sim World and SimRail screenshots. The browser Sol agent implemented this presentation pass; the coordinator reviewed the diff, reran all 28 tests and typechecking, and manually verified departure and reset in the in-app browser with no warning/error logs. See [design revision evidence](m1-review-2/README.md). The original performance and lifecycle results below remain evidence for `m1-review-1`; they are not new benchmarks of the revised layout. Physics and lifecycle code were unchanged.

## Demo

Open [the local production demo](http://127.0.0.1:4173/). The preview server was left running for review. If it has stopped, run `npm ci`, `npm run build`, then `npm run preview -- --port 4173` from the project. The revised HUD was checked at 1920×1080 and 700×656 without page scrolling.

The synthetic railway is 1,200 metres long. The service runs 1,060 metres from Harbour at chainage 40 to Hill Gardens at 1,100, through a curve, climb and descent. A generic EMU responds to notch-based power and braking, resistance and gradient. Doors interlock traction; arriving within five metres and keeping doors open for five seconds completes the service.

The original `m1-review-1` interface is shown below; current screenshots are in the design revision evidence linked above.

![Original Milestone 1 browser driving interface](screenshots/m1-entry.png)

## Work area results

| Area | Result | Evidence |
| --- | --- | --- |
| A Contracts and fixtures | Complete; versioned SI-unit schemas, runtime validation, synthetic route/train/scenario, TypeScript toolchain | [Contracts report](m1-contracts-geometry.md), validation tests |
| B Track geometry | Complete; analytic straights/arcs/slopes, continuity/domain checks, fractional endpoint handling | [Geometry report](m1-contracts-geometry.md), track tests |
| C Dynamics and station loop | Complete; headless 60 Hz simulation, controls, interlocks, arrival/dwell, pause/reset, recorded replay | [Simulation report](m1-simulation.md), eleven simulation tests |
| D Presentation and controls | Complete for M1; Babylon.js WebGL2 scene, console, mouse/keyboard input, lifecycle controls, development metrics | [Browser report](m1-browser.md), display tests, browser scripts |
| E Integration | Complete; clean-directory build, real-time browser service, production interaction/resource checks and lifecycle evidence | Reports and measurement files linked below |

Reference BVE route/train selection remains the explicitly optional unresolved M1 item. No reference content was supplied or imported, and an OpenBVE clone was not needed for this synthetic milestone.

## Verification and review

Coordinator reran `npm run typecheck`, `npm test`, and `npm run build`: all passed, with **28 tests across four files**. The scaffold agent also copied the project into a directory without node_modules or build output, installed the lockfile dependencies, typechecked, tested and built it successfully. That earlier clean run had 27 tests; the final added test verifies non-default destination chainage in the display.

Headless physics tests use independently derived acceleration, coasting, braking and gradient expectations. Input replay snapshots at 10, 40 and 70 seconds agree across simulated 30/60/144 FPS rendering schedules with exact expected tick counts. Full-service replay completes at tick 5091, 84.85 simulated seconds, zero speed, and **−0.645 metres stopping error**. Tests cover moving-door rejection, open-door traction interlock, complete state reset, arrival tolerance, consecutive dwell, and long-frame pause without catch-up.

The browser agent ran the full service in installed Chrome and a separate interaction/resource check against the production build. The coordinator independently ran the real-time service in the Codex in-app browser at 1920×1080 and observed the same completed arrival, open doors and −0.6 m displayed error, with no warning/error console entries. On-screen departure/interlock and production manual driving were also exercised.

Independent review led to fixes before handoff: downhill position creep while doors were open; valid fractional route endpoints being vulnerable to floating-point subtraction; frame-rate tests that needed in-motion checkpoints; upside-down station signage; desktop layout overflow; reset copy; duplicated route distances in the UI; and stale metrics after service completion.

## Measured baseline

Reference hardware: Apple M3 Pro, 12 CPU cores, 18 GB memory, macOS 26.7. Browser automation used installed Chrome 156.0.8078.47, WebGL2, 1920×1080. Node was 22.15.0. Measurements are local and unthrottled, not evidence for the later cold-network release budget.

| Measurement | Observed result | Context |
| --- | --- | --- |
| Complete service | 84.85 simulated seconds | Recorded commands, real-time browser playback |
| Stopping error | −0.645 m | Final completed state |
| Frame interval p95 | 17.4 ms | Last 3,600 visible frames of headless Chrome full drive |
| Production first rendered frame | 427.2 ms after navigation | Local production preview, one smoke run |
| Production scene initialization | 221.7 ms | A subset of navigation startup |
| JavaScript heap used | 29.3 MB | Available Chrome observation after smoke interactions |
| Allocated JavaScript heap | 73.9 MB | Not total process or GPU memory |
| Procedural render meshes | 11 | Static meshes merged by material |
| Production main JavaScript transfer | Approximately 1.31 MB | Compressed local response |
| Page/resource errors | None observed | Production smoke captured page errors, failed requests and HTTP errors |

The smoke run's zero-sample p95 is not a performance result. GPU memory was unavailable through the standard browser measurements. The coordinator's in-app-browser readings differed from headless Chrome, so they are not mixed into one benchmark.

Raw evidence: [full browser drive](browser-measurements.json), [production smoke](browser-production-smoke.json), [browser implementation report](m1-browser.md), and [recorded input fixture](../../tests/fixtures/full-service.json).

The [actual tab visibility test](../../tests/browser/visibility.mjs) passed in isolated headed Chrome with exit code 0. It observed a real hidden document, paused at tick 74; ticks and position stayed unchanged through 1.5 seconds hidden and 0.5 seconds after returning. Explicit resume advanced 29 ticks in 0.5 seconds, without catching up the hidden interval. See [raw visibility evidence](browser-visibility.json). The test disables automation focus emulation rather than overriding document visibility.

Production artifact: `dist/assets/index-Bdxbpyvb.js`, SHA-256 `7af8edc5429db619d15e5eac784badf4c7ae5a3c795885d666c78391e4ad234f`. Build output is reproducible from the lockfile and is not committed.

## Five to ten minute review

1. Open the demo and enter the cab. Try increasing power with doors open: speed and applied power must stay zero.
2. Press **O** to close doors. Press **D** four times to select P4. After about 14 seconds, press **C** to coast. Watch the route curve and the effect of the climb/descent on speed.
3. Approach Hill Gardens and brake using **K**. At approximately 55–60 km/h, maximum braking needs roughly 80–95 metres in this generic model; brake early and release some braking with **J** to adjust. Stop within ±5 m, then **O** to open doors. Completion follows five seconds of open doors. Reset if you overshoot; reverse travel is not implemented.
4. For a repeatable demonstration, open **Developer → Run assisted service**. It resets and drives the same service using six recorded commands. Let it finish without changing handles. The expected stopping feedback is −0.6 m.
5. Try **Space** to pause/resume and switch away from the page while moving. Return to a paused service, then resume explicitly. **R** resets the route, instruments and start screen.

On-screen controls mirror the keys: **A/D** power down/up, **J/K** brake release/increase, **C** coast, **E** maximum brake and power cut, **O** doors, **Space** pause/resume, **R** reset. Pressing and holding a key does not repeatedly change notches.

## Limitations and next decisions

The scenery is a procedural prototype and there is no audio in M1. Handling is a generic forward-only point-mass model, not a validated real train. The line limit is advisory, doors provide a simplified holding interlock, track ends are hard boundaries, and grade joins have no vertical transition curves. Signals, imported assets, detailed train systems, remastering and asset streaming belong to later milestones.

WebGL is the chosen baseline. WebGPU, Safari, Firefox, mobile, controllers, network throttling, extended memory soak, and release-level graphics quality are not verified. The approximately 6 MB uncompressed Babylon.js-based main bundle remains a recorded optimization item, not a hidden build failure. Tests with the installed Chrome executable are developer tooling; players install no native runtime.

Please assess control clarity, camera comfort, stopping feedback, and whether the basic interaction is a useful foundation. Provide the reference route/train and preferred short section when available. Confirm the target desktop/browser scope and proposed later performance budgets at review.

Implementation stops at this review gate. Feedback fixes remain part of M1; M2 begins only after explicit acceptance or an instruction to continue.
