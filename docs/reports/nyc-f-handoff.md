# NYC F / R46 compatibility increment

The first F service is available through the normal library: Stillwell Avenue–Coney Island → West 8th Street–New York Aquarium → Neptune Avenue. Its route ID is `nyc-f`, train ID `r46`, and launch ID `nyc-f-r46`.

Open http://127.0.0.1:4173/?service=nyc-f-r46 or choose NYC Subway F in the library. Begin the service, wait for the initial 30-second boarding period, close doors with **O**, release brakes with **C**, and add power with **D**. **K** applies more brake; **J** releases a notch. The source cab displays MPH while the common driving HUD displays km/h.

## One modern package boundary

Both HK and NYC content use the same saved manifest, service/train/cab JSON, glTF meshes, texture files and audio assets. Importers translate supported BVE formats offline; the browser consumes the normalized package. Source hashes and explicit compatibility choices remain in the package report. See [canonical railway content](../content-format.md).

The current F package is `84f392af6282b3013177`, with 431 hashed files, 377 assets and 1,245 placements. Scenery continues to 2625 m, beyond the unchanged final stop at 2349 m. Original HK package identities and the independently saved Island Line remaster remain unchanged. The F package currently loads about 57 MB before play; streamed delivery for this new route remains future work.

## What is supported

- Three source stations, stopping positions, door sides and dwell rules; later blank timetable targets are explicitly authored.
- Source speed restrictions, station departure holds and the selected approach timers, with corresponding visual signal states.
- R46 traction and electromagnetic straight-air brakes, source cab images, live controls, MPH digits and pressure needles.
- Canonical source motor, running, door, brake and station recordings, including predeparture cues.
- A shared offline conversion path for the selected CSV route, CSV/B3D objects, BMP/PNG textures and train/cab/sound configuration subsets.

This is the original imported presentation. The side agent's NYC remaster candidate remains separate and has not been silently substituted into the playable service. Its reviewed replacements can be integrated into a separately identified route/train package against the normalized asset IDs and source hashes.

## Compatibility limits

This supports the selected three-stop service, not the entire F line or every route variant. Native ATS/plugin safety, power-gap protection, rain and wipers are unavailable. Brake propagation is an aggregate approximation; cant forces, night transitions, needle damping and a full compressor audio cycle are not implemented.

The source's unusual 24-unit, 984-tonne physics configuration is retained. Its extensions define an eight-car, 178.74 m formation. Missing source paths have audited substitutions, twelve decorative placements are omitted, and a pinned official BVE compatibility mountain backdrop replaces the missing sky texture. That backdrop is not a real NYC skyline. Details are in the [source audit](nyc-f-source-dependencies.md) and [packaging report](nyc-f-packaging.md).

## Verification

Root independently passed all 169 tests across 33 files, TypeScript checks, all six package verifications and all six complete service replays on the final package. The F replay serves all three stops in 255.92 simulated seconds with zero interventions, zero overspeed and exactly three departure cues. Existing HK replay times are unchanged.

Static source builders are combined before export, reducing distinct glTF primitives by 75.6%. Tests compare every exported triangle's position, normal, UV, material and sidedness before and after consolidation. Browser visual review also found and corrected the missing background and excessive signal glow; the corrected departure capture has been reviewed by root.

The full production browser journey passed in Chrome, including keyboard departure, live signal states, audio playback, all three stops, completion and replay reset. The measured traversal frame time was 17.6 ms at the 95th percentile on this machine. All 36 sound buffers decoded; the browser scheduled motor, running, door, brake and station recordings without errors. User listening and handling feedback remain valuable.

The final scenery extension preserves the operating route and replay result; its terminal view is checked separately from the full browser run. Exact tested builds and limits are recorded in the [runtime report](nyc-f-runtime.md). The [library check](nyc-f-library.md) verifies all four route cards, six launches, desktop/mobile layouts and F/R46 selection. Source content, converted assets and screenshots remain outside Git; code, tests, tooling and reports are committed by work area.
