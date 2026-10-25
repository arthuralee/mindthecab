# Milestone 4 Polished short route release

Turn the accepted driving, import, remastering, and delivery systems into a coherent short-route experience that a new player can open and complete without developer assistance.

Status: areas A and B authorized on 24 October 2026, prioritizing loading additional routes and trains. M3 is technically verified; Arthur has authorized continued work before being able to perform the listening/gameplay review. This does not record that pending review as completed. Areas C–E remain the later release gate. Governing plan: [architecture and delivery](../architecture-and-plan.md).

Current increment: a local content catalog now offers Island Line and Tsuen Wan Line three-stop services with A246/A279 train choices. It adds the route/train selector, player guidance, settings, results and replay. See [content and player handoff](../reports/m4-content-player-handoff.md) for verification and explicit limits. Preserve M1–M3 checkpoints. Train choice must select real operating/audio data; unsupported original cab/plugin features must be visible limitations. Existing remaster assets remain separate; a side agent is authoring further remasters, so this increment must not overwrite its outputs or claim the full route has been visually finished.

## Current workflow contract

Follow the [content workflow contract](../content-workflow.md): deterministic source import produces playable originals that register in the shared library; agentic remastering starts from those originals and publishes separate packages through that same format and library. Full-source experimental import is distinct from the selected polished short-route release gate. Preserve original packages and report partial remaster coverage. Newly unsupported features require an impact/can-run/implementation-cost report and the user’s support-versus-limitation decision; no silent degradation. Converted inventories alone are not playable content.

## Demo outcome

A stable release-candidate link or local browser build opens to a clear start flow. Arthur can learn the controls, drive the complete short service through consistently finished scenery, receive useful results, and replay it. The accepted milestone build remains available as a checkpoint after review.

## Work areas and independently verified outcomes

### A Complete content and service

Extend the approved remastering treatment across the agreed short route. Finish the selected train/cab, required signage, announcements, environmental transitions, and station details. Keep one service and one time/weather setting. Resolve required missing assets and operational discrepancies from earlier gates.

Agent verification: validate the full dependency graph and all station/track events; run the complete service replay; inspect representative views at every station and each distinct environment. Check actual audio transitions throughout the journey. Required assets have source/provenance records; public distribution remains a separate decision if permissions or hosting are unresolved.

This A/B increment expands original imported content; extending the approved visual treatment across the full route remains outstanding. Existing remasters can be integrated separately after the side agent’s saved outputs are reviewed.

25 October integration increment: **F — Remastered** is a separate route using the existing R46 train. Its saved Stillwell platform, canopy and retaining-wall replacements retain all 61 source placements; the rest of the route and the source cab/audio remain original. Most canopy geometry is behind the starting cab, so paused station reference views supplement the departure demo. This is a candidate for user review, not completion of area A or approval of the full F/R46 remaster. See the [package report](../reports/stillwell-package.md), [runtime review](../reports/stillwell-runtime.md) and [library review](../reports/stillwell-library.md).

### B Player experience

Implement the start flow, concise control guidance, pause/resume, input settings, audio levels, quality settings, loading/retry feedback, and end-of-service results. Prioritize readable controls and keyboard operation. Separate development overlays from the normal interface.

Agent verification: exercise the full first-run journey in a clean browser profile; verify keyboard focus, key release, settings behavior, pause, reset, and replay. Test that audio starts after user interaction and follows mute/volume settings. At the agreed viewport, menus and cab information remain readable with no clipped controls. A user can recover from an asset error without knowing implementation details.

Audio acceptance includes a complete listening pass of the actual release candidate: launch, acceleration, coasting, braking, station dwell, doors, announcements and completion. Check master/train/environment/announcement levels, clipping, loop seams, unintended silence, pause/background/resume and reset. Repeated services must not accumulate voices or decoded buffers. Record browser-specific failures and provide an audible playthrough for Arthur's final review; screenshots or passing event tests alone cannot close this criterion.

The current player increment includes master sound volume and high/low rendering resolution. Input remapping, detailed stopping/punctuality scoring and release-candidate listening acceptance remain outstanding.

### C Performance and browser reliability

Optimize real bottlenecks in geometry reuse, visibility, texture residency, loading, and GPU uploads. Exercise the agreed browser/backend matrix, including the WebGL fallback where part of the target. Do not introduce WebAssembly solely on assumption; any addition needs a measured benefit and a browser-compatible deployment path.

Agent verification: execute three cold-cache startup runs and three complete traversals on the reference configuration, reporting each run and aggregate statistics. Meet the budgets accepted at review: initially 1080p, steady-state p95 frame time at or below 20 ms, no streaming-attributable frame above 100 ms in the scripted traversal, and startup at or below 10 seconds under 25 Mbps/50 ms RTT. Record the actual agreed values if earlier review changed them. Repeated sessions stay inside the established memory/resource budget without cumulative growth.

Also exercise background-tab suspension, network interruption, content retry, and WebGL context loss or equivalent renderer-failure recovery where testable. Unsupported recovery must produce a clear restart path rather than a broken session. Record untested platforms explicitly; do not claim universal browser support.

### D Release assembly and regression evidence

Create a reproducible release-candidate build, version-pinned content manifest, clean launch instructions, controls reference, known limitations, and a checkpoint/rollback procedure. Retain the M1–M3 regression fixtures. Keep the simulation and importer free of native runtime requirements.

Agent verification: install/build using the documented toolchain from a clean checkout; run schemas, geometry, dynamics, operations, import, packaging, and delivery checks appropriate to the final changes. Load the exact release candidate, not only the development server. Verify that the application itself starts no required native process and requests only expected browser resources. Confirm restart/replay and the prior accepted checkpoint still work.

### E Complete player journey and handoff

Perform the final browser playthrough from initial load through results and replay. Prepare a compact report with completed scope, measurements, screenshots/recording, residual limitations, and proposed later work. Optional future features must not be presented as release blockers.

Agent verification: all prior area criteria pass, no known crash or missing required content remains, and a complete service can be finished without development controls. The exact build ID, route/content versions, test environment, and evidence paths are recorded. Link the report to unresolved issues rather than hiding them in a general claim of polish.

## Interdependencies and sequence

| Area | Requires | Can proceed independently of |
| --- | --- | --- |
| A Content completion | Accepted M3 art/delivery approach | B user experience work |
| B Player experience | Accepted operating loop and event contracts | A remaining scenery |
| C Reliability | M3 baseline; final A/B assets for final measurements | D report preparation |
| D Release assembly | Final A/B/C changes for release verification | Early documentation can begin sooner |
| E Final journey | A through D verified on the candidate | V2 service work |

Sequence: A and B can progress together; C measures continuously and repeats on their final output; D pins and verifies the candidate; E exercises that exact candidate. Changes after verification trigger the affected checks and an updated build ID.

## Completion and demo script

- [ ] All five areas pass, including recorded performance and platform budgets.
- [ ] Open the demo in a clean browser session and learn the controls from the interface.
- [ ] Start, drive the whole route, follow signals, and complete station duties.
- [ ] Pause/resume and adjust an audio or quality setting without breaking the session.
- [ ] Complete the audio listening pass, verify sound controls and lifecycle behavior, and supply an audible release-candidate recording.
- [ ] Finish the service, understand stopping/timetable feedback, and replay.
- [ ] Supply the release-candidate link/instructions, checkpoint, verification report, final comparison visuals, and known limitations.

## User review and continuation

Ask Arthur whether driving feel, visual/audio consistency, ease of use, and performance meet the intended quality bar. Address remaining release feedback and reverify the affected work before marking the milestone accepted.

Pause here. Acceptance completes this four-milestone implementation plan. It does not automatically authorize public launch, monetization, further route expansion, or V2 development. Define and approve the next scope after reviewing this release.
