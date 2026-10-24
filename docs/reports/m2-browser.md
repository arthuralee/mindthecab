# M2 browser, cab and audio evidence

The default browser service now loads the selected Island Line source geometry and original visual assets, with A246 as an explicit train replacement. The existing synthetic M1 demo remains available at `?demo=synthetic`. Players need only a browser; native OpenBVE and ffmpeg were developer reference/evidence tools.

## Presentation and original assets

The renderer consumes importer-authored placements and track sampling. Babylon.js8.56.2 glTF loading shares source meshes across420placements. Standard glTF image/buffer URIs are resolved to absolute browser URLs before loading; geometry is not altered by this URL adaptation. Native comparison exposed and corrected exporter handedness, source sRGB material factors and legacy palette transparency. Final private comparison captures at exact445/1420/2270m are in `reference-content/evidence/m2-browser/viewpoints/`, with cab on/off. Native captures are in `reference-content/reference-evidence/`. Visual review confirms recognizable station walls, platforms, advertisements and tunnel placement, including removal of the erroneous blue patch. This is not a pixel-level fidelity score.

Camera eye uses source x=.73m, y=2.5m and z=−.7m relative to train front, vertical FOV45°, and the source Panel.cfg pitch offset−.1919862177rad. The original480×480 cab is drawn on the legacy480×440 panel reference plane; BC/MR pressure and speed needles use the source centers/radii/sweep, doors use source state order, and the combined-handle strip follows source frame ordering. Painted lamps/buttons without an implemented source animation remain static artwork, disclosed in Comparison. Needle shape is a canvas line rather than OpenBVE's compatibility needle texture; damping/cab projection differences are not claimed exact.

Source marker cards now display over their normalized active chainage intervals. The compact simulator HUD additionally supplies stop distance, timetable/dwell, stopping error, handles, doors and safety status. Comparison explains the replacement train, front-car flag repair, authored schedule, training-only signals and audio adaptations. The optional red signal/overspeed training fixture is explicitly labelled; decorative source signal/beacon meshes do not become an operational signalling system.

The Developer reference-camera selector pauses simulation and changes only the rendered viewpoint; resuming exits that mode. The service is not teleported. The short imported slice ends approximately80m beyond Admiralty; its visible black tunnel termination is a content boundary, not an extra imported station or full-route claim.

## Audio implementation and lifecycle policy

An explicit Enter cab action initializes WebAudio and preloads/decodes all26train WAVs plus3route announcements. The selected train's four motor tables drive actual sample selection, pitch and gain through the simulation agent's source-derived helper. Motor voices, speed-driven rolling sound (imported run index4), and equipment Loop.wav run concurrently. Doors, horn, Brake.wav release, Air/AirZero and Leave.wav pilot sound use tick-identified one-shots. Rub.wav is absent, so no invented brake-rub loop is substituted. Source Loop2.wav and Ding.wav are decoded but not assigned invented standard events. Horn UI currently exposes the primary source horn.

Running pitch/mix, aggregate pressure-triggered air release, crossfade smoothing and global volumes are browser adaptations. Source motor table gain/pitch semantics are retained. Users can mute or adjust motor/running/effects/announcement groups. Recording captures the exact post-compressor speaker mix through MediaStreamDestination; it uses no microphone/system capture permission. Completed recordings can play in the Developer panel.

Pause/background stops and disconnects active loops, fading voices and one-shots. Explicit resume reconstructs loops from current state. An interrupted announcement is discarded and is not replayed from the start; its event remains consumed. Reset clears playback/event history. Initialization is shared across concurrent starts; decoding is staged locally so a failed batch cannot pollute retries. Reset/pause supersede an in-flight start. Recording is disabled before audio is ready and errors are surfaced inside the panel.

Two lifecycle unit tests exercise shared initialization, failed-decode retry, actual source disconnection (including fading loops), and event deduplication. Additional tests verify source panel sweep/handle frames and repeated-frame event consumption.

## Isolated normal-service browser baseline

`BASE_URL=http://127.0.0.1:4173 EVIDENCE_DIR=reference-content/evidence/m2-browser/final-normal node tests/browser/m2-verify.mjs` passed in installed Chrome156.0.8078.47, headless,1920×1080, WebGL2, against content build2b6ba42ef1adc6ecd9f1. It exercised early departure interlock, emergency/clear, horn, mute, pause, reset, then the actual-command assisted service. Completed at tick14100 /235.0simulated seconds, final chainage2271.941940768623m, speed0, all3stops completed, final stop error+1.9419408m. Both door-open/close cycles and Leave.wav occurred exactly twice; primary horn once; each of3announcement asset IDs once. No page errors, required HTTP failures or internal request failures occurred. Raw evidence includes checkpoint recovery data and full measurements.

| Observation | Measured value |
| --- | ---: |
| First rendered frame since navigation |785.2ms|
| Explicit start click to audio-ready/unpaused |349ms|
| Rolling p95 frame interval |17.5ms|
| CDP encoded network bytes |12,663,910B|
| Resource Timing transfer-size sum |12,685,004B /263entries|
| JS heap used /total |63,506,854B /134,252,254B|
| Decoded audio buffers |29 /35,164,648B float PCM|
| Sum of decoded recording durations |155.0929s|
| Declared PNG base decoded estimate |4,785,664B|
| Cab decoded estimate (subset of PNG total) |1,386,944B|
| Shared raw geometry buffer estimate |108,864B|
| Source mesh assets /placements |26 /420|

Frame p95 uses only the last3600visible frame intervals and excludes delta≥250ms; it is not a whole-traversal distribution. A ≥250ms gap while driving deliberately pauses, and the normal replay test fails on an unintended pause. Startup is fresh-profile local preview without network throttling, not a25Mbps/50ms cold-network result. JS heap includes developer capture activity and excludes many native allocations; decoded/geometry figures are estimates, not GPU memory. The normal baseline preceded the small final post-compressor output attenuation; physics, world and frame scheduling are unchanged by that audio headroom fix. Training/lifecycle concurrent runs are not used as replacement performance baselines.

## Audio headroom and pending listening

Root decoded the preliminary full browser recording and found Opus reconstruction could overshoot full scale (peak+0.267790dB,1.031311). It was not acceptable to claim guaranteed headroom from WebAudio compressor settings alone. A final0.75gain after the compressor now feeds both speakers and recording. Final training decoded output peaks at −2.047282dBFS (absolute peak0.790016), RMS−18.448348dBFS over257.04s. The34.02s mixed horn/motor/announcement stress capture peaks at−2.478841dBFS (0.751723), RMS−19.298464dBFS. Both have zero samples above full scale, zero NaN/Inf samples and no exact-zero runs. These are decoded captured-output measurements, not a guarantee about every possible mix.

The available audio inspection tool explicitly does not support audio input. Consequently no agent claims perceptual listening, native timbre equivalence, absence of audible loop discontinuities, or completed subjective audio acceptance. Final private excerpts and objective waveform checks are supplied for Arthur's listening review. This acceptance item remains pending rather than being inferred from a waveform.

## Final training, lifecycle and visual checks

The final training run passed at258.233333s /tick15494, chainage2271.982247m, error+1.982247m, all3stops completed, signal clear, no occupied protected section and normal safety status. It actually stopped before the red training signal and resumed after release. Expected door/pilot/horn and all3announcement counts passed; the additional signal stop produced a third brake/air release. Page/resource errors were empty. This run used final0.75output gain; concurrent headed lifecycle work makes its frame measurements unsuitable as the isolated baseline.

The headed lifecycle test used actual tab visibility changes in a private Chrome instance. During an announcement with4loops and1one-shot, reset reduced active voices to0/0. A later actual hidden-tab transition held tick1977 through return, with no active voices; explicit resume advanced to2007 without catch-up or stale announcement replay. All29decoded buffers remained available and errors were empty. Exact-reference viewpoint/resume checks,700×656 pane smoke and synthetic M1 smoke also passed. Station screenshots were visually inspected against native captures; source marker cards and the final transparency correction are visible.

Private listening excerpt: `reference-content/evidence/m2-browser/audio-review/32-second-review.wav`. Its cue order is acceleration0–6s, cruising / power-coast control6–12s, braking12–18s, doors18–24s, route announcement24–32s. The cruising interval is not asserted to have zero motor acceleration throughout. Numeric measurements and source-recording offsets are tracked in `docs/reports/m2-audio-measurements.json`; private full recordings remain in `final-normal/` and `final-training/`. Waveform matching found source door-close/open and first-announcement onset correlations0.597/0.984/0.827 respectively; this is objective event evidence, not perceptual approval.

Final scripts: `m2-verify.mjs` normal and `TRAINING=1`, `m2-lifecycle.mjs`, `m2-viewpoints.mjs`, `m2-verify.mjs` with `SMOKE_ONLY=1 VIEWPORT_WIDTH=700 VIEWPORT_HEIGHT=656`, original `verify.mjs` synthetic smoke, and `python3 tests/browser/analyze_m2_audio.py`. Evidence directories are respectively `final-normal`, `final-training`, `lifecycle`, `viewpoints`, `pane`, `synthetic-regression`, and `audio-review` beneath the private evidence root.

## Commands and scope

`npm run typecheck`, `npm test` (73tests), and `npm run build` passed before final browser runs. The existing large Babylon.js bundle warning remains. Full imported normal service, training service, actual headed background/announcement lifecycle, exact reference viewpoints, pane smoke, and M1 fallback are tested by scripts under `tests/browser/`. Browser/profile tooling uses isolated temporary profiles and does not attach to personal Chrome tabs. Binary route-derived screenshots/audio stay under ignored `reference-content/evidence/`; reports and numeric summaries may be tracked. No gameplay/native runtime installation is required by the player.

## Departure-control feedback correction

A user session exposed a recoverable but poorly explained departure hold: closing doors before boarding completed discarded dwell progress, while the HUD showed only a zero-second timetable wait. Premature closure now keeps doors open and preserves boarding progress; the live HUD explains the boarding countdown, door action, timetable hold, brake release and power control. A defensive closed-door/incomplete-boarding message explicitly says to reopen with O. Pausing explains that Resume is required for countdown progress.

The brake-release event now distinguishes native driver-handle Brake.wav from pneumatic Air/AirZero events. Reducing a real brake notch plays Brake.wav immediately; actual pressure exhaust independently selects its imported air sound. Open doors intentionally retain the station brake hold, so moving the handle while boarding does not imply an air exhaust. Muted state remains explicit on the Sound button; audio requires Enter cab initialization. Perceptual listening remains pending.

`node tests/browser/m2-departure.mjs` passed against production preview in a private Chrome profile. It exercised premature closure and power rejection, retained boarding, completed15s boarding, valid closure, partial and full brake release, then manual D power and actual movement. Recorded counts were Brake.wav3, Air.wav2 and AirZero.wav1; the first partial release produced Brake.wav1 and Air.wav1. Actual captured output, screenshot and raw measurements are private under `reference-content/evidence/m2-browser/departure-feedback/`. Unit regressions cover guidance and distinct sound-event mapping; no personal browser tabs were modified.
