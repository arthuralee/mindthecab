# Stillwell playable remaster integration

This increment connects the side agent's saved NYC scenery candidate to the playable modern content format. It adds **F — Remastered** (`nyc-f-remastered-r46`) as a separate route in the service library. The original F route remains available. The existing R46 train supplies the original cab, operating data and sounds; the saved R46 exterior candidates are not part of this increment.

## Demo

Open `http://127.0.0.1:4173/?service=nyc-f-remastered-r46`, or choose **F — Remastered** in the library. Begin the service and drive the three-stop Stillwell–West 8th Street–Neptune Avenue journey normally.

For a close look at the canopy, open **Dev → Reference camera → Stillwell platform and canopy · 1000m**, and use **Cab on/off** in that panel. Reference cameras pause the simulation and do not move the train. Select **Live cab**, restore the cab and resume when finished. Most canopy geometry is behind the original starting position, so the initial driving view is not representative of the whole scenery sample.

The saved platform, canopy and retaining wall replace three original assets at all 61 original placements, with anchors between 950 and 1175 m. All other scenery remains original. No generative authoring runs during packaging. The saved candidate's pending user review status is retained; this handoff does not approve new art or complete M4.

## Verification and scope

Root independently reran all 169 Vitest tests, three focused packaging tests, all seven content verifications and all seven headless service replays. Both F services complete in 255.91666666666666 simulated seconds at 2347.4044512045994 m, with all three stops and departure cues, no interventions and no overspeed. The six existing package build IDs and default HK launch remain unchanged.

The isolated Chrome 156 browser run also completed the whole remastered F service, verified keyboard departure and signal changes, then reset successfully for replay. It reported 2.272 s startup and 17.5 ms traversal/moving p95 frame time at 1440×1000, with no runtime/audio errors. All 36 source audio buffers and required playback events were verified; this does not replace the pending perceptual listening acceptance. These are single-run local measurements, not the M4 network/browser performance gate.

Root reviewed matching actual-game station views at 1000 and 1100 m, the source cab at departure, and the original continuation at 1250 m. Saved geometry is opaque and aligned to the original track/platform layout; the surrounding original trains, track, scenery and background remain visibly lower detail. The saved scenery uses scoped daylight/PBR materials without changing global exposure or the source signal glow. This is an integration preview, not the final lighting or full-route art pass.

Current content build: `679e6f9c5309eebd4087`, based on original F build `84f392af6282b3013177`. The package has 450 pinned files totaling 65,604,216 bytes versus 431 files and 57,441,235 bytes for the original. These are manifest file totals, not cold-network transfer measurements. Original resources remain packaged for provenance and continuation.

Detailed final browser evidence, measurements and limitations are in the [runtime report](stillwell-runtime.md). The [library report](stillwell-library.md) covers the actual-game preview, five route cards, seven launches and responsive selection checks. The [package report](stillwell-package.md) describes source locks, immutable publication and exact service/cab/audio invariance.

Review this bounded playable candidate before integrating more scenery or the seven saved R46 exterior modules. A remastered cab, complete consist presentation, expanded route coverage and final listening/performance release gates remain separate work.
