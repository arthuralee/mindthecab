# Milestone 2 review candidate

24 October 2026. Island Line **Sheung Wan → Central → Admiralty**, with **A246** replacing the missing source default train. Implementation was delegated to Sol agents, with independent review, native-reference execution and integration verification by the coordinating agent. This is the original-content compatibility baseline. M3 has not started.

## Review status

All automated work-area checks pass, including the complete normal/training browser services, native dynamics comparison and actual audio/background/reset lifecycle. Root independently reran all 73 tests, type checking and the production build, reviewed native/browser images and drove the final build manually in the embedded browser. Perceptual audio quality remains **pending Arthur's listening review**: this environment can capture and analyze output but cannot listen to it. No claim of completed listening comparison is made. See [the browser evidence](m2-browser.md).

## Launch and drive

The local production preview is [http://127.0.0.1:4173/](http://127.0.0.1:4173/). To rebuild from the extracted local library:

```sh
npm ci
npm run build:content
npm run verify:content
npm run build
npm run preview -- --port 4173
```

`reference-content/library` links to `~/Downloads/bve`. Copyrighted assets, native reference tools, screenshots and recordings remain local and ignored by Git. Players need only a desktop browser; Mono and OpenBVE are development comparison tools and are not part of the browser runtime.

1. Click **Enter cab** to enable audio. Keep doors open for the initial 15-second dwell.
2. Close doors with **O**, release brakes with **C**, and apply power with **D**. **A** reduces power; **C** coasts.
3. Use **K/J** to increase/release braking. Stop within 5 m of Central, open doors with **O**, and satisfy the 20-second dwell and displayed departure time.
4. Repeat at Admiralty. **H** sounds the horn; **E** applies emergency braking; **Q** resets safety once stopped. **Space** pauses; **R** resets. Overshooting requires a reset because reverse driving is outside this prototype.
5. For a complete demonstration, use **Developer → Run assisted service**. It issues ordinary controls through the same simulation. The normal service completes in 235 simulated seconds.
6. **Developer → Restrictive signal training** selects a separate authored restriction. Run the assisted service to see a stop before red, release and rear-clearance behavior. It is not historical Island Line signalling.

**Comparison** explains deliberate differences. The reference camera selects the three source stop chainages for visual inspection, independent of the live train position. M1 remains at `?demo=synthetic`.

## Verified work areas

| Area | Result and evidence |
| --- | --- |
| A: route import | Selected Big5 RW subset, source-bound station repair, explicit A246 substitution, block geometry and dependency diagnostics. Root independently passed all 10 route fixtures. [Importer report](m2-importer-assets.md). |
| B: asset conversion | 26 mesh resources, 66 logical textures and 29 WAV resources; 420 placements. All 151 output hashes and references pass. Repeated builds are byte-identical. Native/browser comparison exposed and corrected coordinate reflection, color-space and palette-transparency errors. [Asset report](m2-importer-assets.md). |
| C: train behavior | Actual official OpenBVE assemblies provide independent traction, pressure and whole-train measurements. All four 60-second cases pass predeclared 2 m / 0.05 m/s tolerances; observed maxima 0.366 m / 0.0183 m/s. Root reproduced the reference CSV byte-for-byte. [Train report](m2-train-operations.md), [reference setup](m2-reference-execution.md). |
| D: operations | Doors, dwell/departure hold, stops, announcements, reset, emergency and separately authored signal training pass. Recorded service completes both stops at 235 s; final stop error +1.942 m. Moving replay states/events match across 30/60/144 FPS. [Operations evidence](m2-train-operations.md). |
| E: browser integration | Complete normal and restrictive-training services, small-pane interaction, reference-camera controls and actual headed audio/background/reset checks pass. Root manually verified start, power, braking controls, horn, pause/comparison and reset. [Browser evidence](m2-browser.md). Human listening and acceptance remain pending. |

Content build ID: **`2b6ba42ef1adc6ecd9f1`**. Manifest contains **11,572,249 bytes** across 151 generated files, excluding the manifest itself. Required in-scope assets resolve. The undeclared source FreeObj151 is omitted with a warning, and two unresolved sounds outside this service remain visible in diagnostics. Source downloads are unchanged.

Verified implementation commits on `codex/milestone-2`: `fd85877` route import, `e1c18db` train/operations and native comparisons, `50575cc` asset packaging, and `930ffd4` browser/cab/audio integration. The final production build passes; the existing large Babylon.js chunk warning remains a later optimization item.

## Compatibility and decisions for review

| Behavior | Preserved or deliberate difference |
| --- | --- |
| Route | Source station chainages 445 / 1420 / 2270 m, block-based scenery placement, curves, grades and original assets are imported. Malformed Central fields and nested-parenthesis paths have explicit repairs. |
| Train | Source A246 has a contradictory front-motor flag. Raw native parsing gives a massless front trailer and 105 t total. The browser uses an explicit correction to eight powered cars, 120 t and a 146.1 m footprint including coupler gaps. Raw and normalized reference results are retained. |
| Dynamics | Sixteen axle locations contribute gravity. Rigid aggregate dynamics, simplified reservoirs, fixed atmosphere and simplified constant-speed control remain approximations. Controlled reference agreement is not universal BVE compatibility. |
| Timetable | Source timetable fields are blank. Schedule, dwell and 80 km/h ceiling are authored. Preceding traffic and turn-back operations are outside this service. |
| Signalling | The slice supplies decorative models and no operational beacons. Normal driving adds no invented historical supervision. Restrictive-signal and overspeed supervision are clearly labelled training. |
| Presentation | Original low-resolution cab/artwork remains. Speed, pressure, doors and handle display are live; other painted controls are static. Original marker cards are shown over their imported intervals. Unlit materials preserve a simple legacy baseline, without claiming native lighting equivalence. |
| Audio | Original motor tables, samples, rolling, doors, horn, air/brake release and three announcements are connected to state/events. Mix levels, crossfades and rolling response are browser adaptations. Interrupted one-shots are discarded on pause/reset; current loops rebuild on resume. Listening quality is unaccepted. |
| Delivery | The short slice loads together. Chunk streaming, remastering, access control and monetization are later milestones. No asset-extraction resistance is claimed. |

## Measured browser baseline

The isolated normal browser run completed all three stop IDs in 235 s at 2271.941941 m with zero speed, doors open and no page errors, required request failures or unresolved audio. Each of the three announcements played once; two door-open/door-close/departure cycles and one test horn were counted. First rendered frame was 785.2 ms after navigation, and audio became ready 349 ms after the start click. The final rolling p95 frame interval was 17.5 ms. The window contains the last 3,600 visible intervals below 250 ms; stalls above 250 ms trigger a pause, and this run asserted no unintended pause. This is a local production-preview measurement, not a throttled-network result.

Chrome reported 63,506,854 bytes used JavaScript heap and 134,252,254 bytes allocated heap at completion. Decoded audio consumed 35,164,648 bytes in 29 buffers. Logical texture base levels sum to 4,785,664 bytes, including aliases and excluding GPU/mipmap overhead. Browser resource entries reported 12,685,004 transferred bytes. CPU/GPU process memory was not measured.

The normal run precedes the final output-headroom adjustment, which changes both speaker and recording gain after compression. The final training/lifecycle recordings verify the adjusted audio path. Original normal evidence remains at `reference-content/evidence/m2-browser/final-normal/`.

The headed lifecycle test used a private Chrome profile and real tab backgrounding during an active announcement. Reset stopped four loops and one one-shot; backgrounding also cleared all voices and held tick 1977 unchanged until explicit resume. Resume advanced normally to tick 2007 without replaying the interrupted announcement. Buffers remained at 29, with no page errors. Root independently checked these records. The mixed horn/announcement/motor stress capture has a decoded peak of −2.479 dBFS, RMS −19.298 dBFS and no nonfinite samples after the output-headroom adjustment. These objective checks do not establish audible quality.

The final training service completed in 258.233 s with +1.982 m stopping error. Browser checkpoints show a complete stop at 1781.940 m before the 1800 m red signal, followed by a clear signal and rear-aware occupancy: the section remained occupied at front position 2034.560 m, then cleared after rear passage. There were no page or required request errors. Root independently decoded the full final recording: peak −2.047 dBFS, RMS −18.448 dBFS, no NaN/Inf samples. Training and headed lifecycle ran concurrently, so their frame times are not used as the performance baseline.

## Proposed M3 budgets for this reference machine

Reference desktop: Apple M3 Pro, 12 CPU cores, 18 GB memory, macOS 26.7. Current measured browser is Chrome 156, WebGL2, 1920×1080. These are proposed ceilings to review before M3, not claims of current cross-browser or throttled-network verification.

- Steady-state rolling p95 frame interval ≤20 ms at 1080p; no streaming-attributable frame >100 ms in the later scripted delivery test.
- Initial transferred application plus content ≤20 MiB; driving ready ≤10 s under the planned 25 Mbps / 50 ms RTT cold-cache test.
- Used JavaScript heap ≤192 MiB after a complete service; repeat sessions must stabilize without cumulative growth.
- Resident decoded texture base levels ≤128 MiB and decoded audio ≤64 MiB. Texture estimates exclude mipmaps, driver copies and other GPU overhead; GPU memory is not directly measured.
- Retain required train audio through scenery unloading; limit decoded assets by explicit ownership rather than relying on garbage collection timing.

## User review gate

The private [32-second audio montage](../../reference-content/evidence/m2-browser/audio-review/32-second-review.wav) includes acceleration, cruising/coasting, braking, doors and an announcement, in that order. It contains deliberate edits between excerpts; use the [complete final recording](../../reference-content/evidence/m2-browser/final-training/browser-audio.webm) to assess continuous transitions. The [objective audio measurements](../../reference-content/evidence/m2-browser/audio-review/objective-audio.json) identify exact source times and levels. No listening claim is implied by these files.

Arthur should test manual handling, stop/dwell feedback, cab readability and route recognizability, then listen to acceleration, coasting, braking, doors, horn and announcements. In particular, assess level balance, abrupt loop transitions and whether the A246 sound feels credible. The explicit train repair, authored timetable/training, original low-resolution presentation and dynamics approximations require acceptance or requested changes.

Do not begin M3 automatically. Incorporate feedback and reverify affected work before remastering or delivery work proceeds.

## Manual-review feedback: departure and brake release

The first review exposed a misleading departure hold: closing before boarding finished reset dwell, while the HUD said to wait even after the scheduled time. Premature closure now leaves doors open and retains boarding progress. The HUD gives a boarding countdown and specific door/brake/power instructions, including pressure-release delay after power selection. The authored timetable and downhill hold remain enforced.

Brake handle reductions now play the original `Brake.wav` immediately. Separate pressure-exhaust events select `Air.wav` or `AirZero.wav` as pressure falls, instead of waiting until almost zero and playing both together. While doors are open, the existing maximum-brake hold still applies, so pneumatic exhaust starts after closure. A246 has no `AirHigh.wav`; no replacement is invented.

The private browser regression exercises the original early-close sequence, preserved boarding progress, valid door closure, partial/full release audio and manual departure. Root independently reproduced the sequence through the in-app browser and observed P3/B0/closed doors accelerating beyond 70 km/h; the private screenshot is `reference-content/evidence/m2-browser/departure-feedback/root-manual-departure.png`. All 79 tests, typecheck and production build pass. The final absent-sample guard is additionally covered by the audio unit regression. This verifies controls and sound triggering, not perceptual sound quality. Route/train assets and captured evidence remain ignored by Git.
