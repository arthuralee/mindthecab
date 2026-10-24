# Milestone 3 candidate: agentic remastering and streamed delivery

Status: implementation and technical verification complete; awaiting Arthur’s visual, listening and gameplay review. This is a review candidate, not an accepted milestone. Full M4 has not begun. The original M3 requirements remain in [the milestone plan](../milestones/03-remastering-and-delivery.md); the new skill refines the authoring workflow rather than replacing audio or streamed delivery.

## Demo and scope

Open <http://127.0.0.1:4173/?look=remastered> with the production preview running. The original M2 root URL and `?look=study` checkpoint remain available.

Enter the cab, wait for the 15-second boarding dwell, press **O** to close doors, **C** to release the brake, and **D** to add power. The normal Sheung Wan → Central → Admiralty service uses the same operating data. **Developer → Run assisted service** drives the same simulation through ordinary controls. **Original / Remastered** compares presentation at the same train position; reference-camera choices pause the simulation without teleporting it.

The saved remastered scenery covers 390–870 m, with the platform ending at 520 m. Original scenery continues beyond the sample. This milestone does not claim a fully remastered station-to-station journey. The dimensional cab remains through the service. Train sounds retain the original recordings and motor tables with revised mixing, loop joins and an authored station/tunnel acoustic treatment inside the sample.

## Work areas and connection points

| Area | Implemented result | Evidence / review |
| --- | --- | --- |
| Agentic authoring skill | Inspect supplied references, choose suitable tools, create candidates, inspect the running game and motion, iterate, then save reviewed outputs with explicit approval status. | [Skill](../../skills/remaster-route/SKILL.md), metadata validation and independent forward review against the actual reference images/export task. |
| Saved asset export and overlays | Standard glTF, binaries and textures with live cab node/material bindings; exact placement and transitive source-dependency hashes; actionable conflicts on source changes. | [Content report](m3-content.md); unchanged rebuild, unrelated-source rebase, changed mesh/texture, missing placement and invalid-range regressions. |
| Versioned package builder | Three remastered chunks, ten original placement chunks, deduplicated saved dependencies, immutable snapshots of original service/train/panel/audio/scenery; atomic manifest publication. | All packaged resource sizes/hashes/dependencies and nine cab bindings verified. Normal builds consume saved assets and invoke no generative tools. |
| Animated sample doors | Three representative paired bays with fixed frames, separate moving pane/trim assemblies and stop-aligned live bindings. | Vertex clearance checks at five motion fractions, real browser open/close/reopen checks, and matching 420/430 m screenshots. |
| Runtime delivery | Visibility/time-to-entry prefetch, bounded concurrency, cancellation, shared ownership, unloading/reloading, lazy original comparison, loading hold and retry. | Real browser failure/recovery, offline interruption, version pinning, repeat-resource checks and actual cold-start request traces. Final performance measurements recorded below. |
| Audio | Source-preserving mix, finite early reflection, cached nondestructive 4 ms loop overlap, audio-clock suspension during delivery waits. | [Audio report](m3-audio-review.md); matched full replay captures, held-announcement browser test, waveform/loop checks and memory accounting. Human listening remains pending. |

HTTP gzip compresses immutable model, JSON and WAV responses without changing decoded bytes or manifest hashes. Negotiation honors explicit exclusions, identity/range fallback and `Vary: Accept-Encoding`; a bounded server cache retains at most 64 entries / 32 MiB of compressed results. The Vite development/preview plugin supplies this locally. An eventual production host/CDN must offer equivalent compression and cache semantics; these transfer measurements do not apply to an uncompressed static host.

The runtime consumes the saved exported files; procedural study constructors are loaded only for the separate `?look=study` checkpoint. Pure instrument calibration is shared with the imported live bindings. Simulation definitions and events do not depend on scenery residency. Audio buffers are owned independently of visual chunks; a delivery wait freezes the train, timetable and audio playback clock together.

## Candidate identity and assets

Content build `4ec6c3a5e05b4aa4593461dc`, manifest SHA-256 `3b8779f726f7ccbc69daa43b1239825791128422453f826b3a6c56a05939d80e`. There are 195 logical resources / 190 unique files totaling 32,519,824 bytes. This is the full package size, not the startup transfer or resident memory. The M2 source build is `2b6ba42ef1adc6ecd9f1`.

Source downloads remain unchanged under `~/Downloads/bve`. The current saved export is under ignored `reference-content/remaster/candidates/psd-v1/`; the earlier static-door snapshot remains at `reference-content/remaster/approved/`. Each snapshot’s `approval.json` separates Arthur's source-study approval from the exported candidate awaiting runtime/user review. Reference/output hashes, actual dimensions, tool versions, source mappings and evidence locations are retained. The legacy directory name does not confer approval. Published local packages are under ignored `public/content/remastered/<buildId>/`, copied into `dist/content/` for preview. Source and generated assets, screenshots and audio captures are outside Git.

## Verification and measurements

Root independently reproduced the final saved-candidate build and its exact manifest hash, verified all packaged resources, ran all 111 tests and TypeScript checks, checked the source-range validation and publication tests, and reviewed the exported cab/platform and open/closed door screenshots. Root also drove the final 4173 preview manually through door closure, brake release, power and coasting into the tunnel, checked live instruments, then reset it for Arthur. Review caught and corrected the imported needle handedness and material conversion differences; the exported runtime now uses the accepted gauge calibration and dark dial-face contrast.

The full audio harness uses the same commands/states/events in both modes (replay SHA-256 `cec5ecf4f6fc5eceb8af1317482ec943aa847c82ee795ca30b5cf841d78994ee`). Decoded stereo output has no full-scale or nonfinite samples in either recording. Representative loop discontinuities decrease; that is evidence of reduced click risk, not proof of inaudibility. Total decoded audio, including processed copies, is 43,798,864 bytes, below 64 MiB. The held-announcement test preserves its exact audio-clock position across a 1.4-second wait.

The final production run completes Sheung Wan, Central and Admiralty with every recorded technical budget passing. Reference desktop from M2: Apple M3 Pro, 12 CPU cores, 18 GB RAM, macOS 26.7. Measurement: Google Chrome 156.0.8078.47, WebGL 2, 1920 × 1080, cold browser cache, emulated 25 Mbps / 50 ms RTT. The service uses the normal simulation and controls through the assisted driver.

| Measurement | Result | Budget |
| --- | ---: | ---: |
| Cold navigation to driving, including audio | 7.14 s | ≤10 s |
| Initial HTTP transfer | 17,563,508 bytes / 16.75 MiB | ≤20 MiB |
| Driving frame interval p95 | 17.6 ms | ≤20 ms |
| Maximum driving streaming frame | 38.7 ms; zero >100 ms | ≤100 ms |
| Peak sampled JS heap | 144,000,141 bytes / 137.33 MiB | ≤192 MiB |
| Peak sampled decoded texture base levels | 29,329,040 bytes / 27.97 MiB | ≤128 MiB |
| Peak decoded audio, including processed copies | 43,798,864 bytes / 41.77 MiB | ≤64 MiB |

Warm scenery readiness was 1.24 s; this is not a warm audio-ready measurement. The maximum frame during startup streaming was 67.7 ms. Full-navigation instrumentation also records a 982 ms initialization frame before driving; this is included in the 7.14 s startup result, not hidden as a smooth-driving frame. There were no page errors. Root independently compared the uncompressed-baseline and final optimized simulation snapshots: every field matches at tick 14,100 / 235 s, with all three stops completed. Heap and decoded-resource peaks are sampled once per second; texture accounting excludes mipmaps and driver/GPU copies. This is one reference-machine/browser run, not a universal performance claim.

The earlier uncompressed run completed the service but failed startup at 10,802.5 ms and 28,324,673 transferred bytes; its evidence remains under `reference-content/evidence/m3/performance/`. Lossless negotiated HTTP compression resolved the transfer/startup failures without changing saved geometry, textures or audio. Final evidence is under `performance-optimized/`.

## Evidence and review sequence

Final functional evidence for build `4ec6c3a5e05b4aa4593461dc` is under `reference-content/evidence/m3/delivery-optimized/`; `delivery-final/` is an earlier baseline. Four repeated boundary visits settle at 363 meshes, 129 materials and 28,676,752 decoded texture bytes. Cold traces omit the later-only glTF and buffer until needed. Injected top-level and dependency failures, offline interruption, retry, pinned-version updates and warm reload all pass.

`reference-content/evidence/m3/lifecycle/` records delayed double-Resume, obsolete failed decoder ownership, and six live platform-door leaves. `reference-content/evidence/m3/m2-smoke/` preserves the original root demo; `reference-content/evidence/m3/checkpoints/` verifies the original study, including comparison/reset and 700 × 700 layout. `performance-optimized/` is the final compressed-production performance run. Audio evidence remains in `reference-content/evidence/m3-audio/`.

For a short review:

1. Open the M3 URL and enter the cab. Compare **Original / Remastered** at the platform and check instrument readability.
2. After the initial dwell, close doors, coast to release the brakes, and add power. Drive into the tunnel, or use **Developer → Run assisted service** for the full service.
3. Inspect the optional delivery diagnostics as chunks arrive and leave. The artistic sample ends at 870 m; original scenery continues after that.
4. To inspect animated platform doors, reset, enter, let the initial dwell finish, then choose **Developer → reference camera 420 m or 430 m** and switch the cab off. The operational train stays at 445 m. **O** closes/reopens its doors and the three paired screen-door bays.
5. Compare the matched original/remastered audio clips and report visual, sound or interaction feedback before M4.

## Review items and limitations

- Three representative paired platform-door bays at 426, 432 and 438 m slide behind the train stopped at 445 m. All pane/trim parts move together in a separate pocket plane; the remaining bays retain static geometry. Travel and placement are authored approximations. Reference cameras at 420/430 m allow motion inspection without moving the operational train. Browser motion tests verify all six leaves travel exactly 1.38 m and return to their exported closed positions; fixed-view open/closed screenshots were reviewed independently.
- The exported material conversion and new acoustic balance require Arthur's visual/listening review. The reference photos do not establish historical station or train accuracy.
- The art treatment still ends at the sample boundary. Chunk delivery is independent of how much of the route has been artistically remastered. A texture style change there is not a failed asset request.
- Local HTTP preview satisfies delivery testing; no accounts, paid access, public hosting or extraction resistance is implemented.

Review the matched 37-second `original-review.wav` and `remastered-review.wav` under `reference-content/evidence/m3-audio/`; full 128.88-second captures are available for continuous joins and transitions. The short excerpts cover acceleration, platform-to-tunnel transition, coasting, braking, station doors and departure. Human listening acceptance cannot be replaced by automated waveform checks.

Pause implementation for Arthur’s M3 review and address the resulting feedback. Begin M4 only after explicit acceptance or instruction to proceed.
