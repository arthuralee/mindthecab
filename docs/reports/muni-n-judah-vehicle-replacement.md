# N Judah parked vehicle replacement

23 November 2026. Arthur rejected the crude cars in `visual-v7` after the scenery refinement. They should have blocked that visual handoff: foreground props remain conspicuous at stops and through the cab. All 42 generated silhouettes have now been removed from the visual-scene recipe and replaced with saved vehicle models. This candidate still awaits Arthur's visual acceptance; the scenery pass is not a claim of near photorealism.

## Saved candidate and sources

- Review library: `reference-content/muni-n-judah/vehicles-review-v4/`, build `authored-ef2682cd18980ad8a30c`.
- Prepared pack: `reference-content/muni-n-judah/vehicles-v4/`, `prepared.json` SHA-256 `58b886b7b7ecbaf013141533e06609e6641f9cc0dadc9d21a9635d35d9b824fa`.
- Source downloads/previews/API metadata: `reference-content/muni-n-judah/vehicle-research/`.
- Evidence: `reference-content/muni-n-judah/review-vehicles-v4/`; earlier material trials remain saved independently.
- Local isolated review: `http://127.0.0.1:4192/?service=sf-n-judah-sunset-sf-siemens-lrv4`. The server is retained under Arthur's earlier explicit review-server override. His existing paused drive on port 4193 is preserved.

The four models are CC0 assets by tevy: [family sedan](https://tevy.dev/models/family-sedan), [hatchback](https://tevy.dev/models/hatchback), [SUV](https://tevy.dev/models/suv) and [pickup](https://tevy.dev/models/pickup-truck). `vehicle-sources.json` pins the original versioned URLs, SHA-256, sizes and source triangle counts. Raw downloads were verified against the publisher's saved model index. These are generic vehicles, not surveyed parked cars or photographic scans from the actual street.

| Prototype | Source LOD | Triangles retained | Joined material primitives | Placements |
| --- | ---: | ---: | ---: | ---: |
| Sedan | 2 | 5,632 | 16 | 11 |
| Hatchback | 1 | 10,512 | 18 | 10 |
| SUV | 1 | 10,902 | 19 | 11 |
| Pickup | 1 | 11,702 | 25 | 10 |

Real vehicle proportions, curved bodywork, wheel arches, round tires, wheel faces, mirrors, window boundaries, trim and lamps replace the old coarse wedges and square wheels. Source units are meters; preparation ground-centers each prototype and checks its bounds. Ordinary placement poses retain the curbside anchors and follow the street grade. The existing static receiver shading remains an approximation, not a live car shadow.

`tools/authored/static-props.ts` decodes Meshopt/KTX2 offline with an explicit saved glTF Transform/KTX toolchain, joins same-material primitives and writes ordinary external glTF/BIN/PNG assets. Geometry and all selected source triangles are retained. Materials preserve source occlusion/tire maps and clearcoat. Authored paint is restrained blue, red, grey and beige. Parked lamps are switched off. Glass is opaque reflective tinted glazing; transparent interiors and real-time refraction are deliberately not simulated.

Photographic reflections come from Andreas Mischok's CC0 [Urban Street 01](https://polyhaven.com/a/urban_street_01) HDRI at Poly Haven. The pinned 1K RGBE source is decoded in linear radiance, resampled into a 128px cubemap and GGX-convolved offline with the existing environment encoder. Exposure is 1; route reflection intensity is 0.75. Diffuse irradiance is suppressed. This is a generic London overcast street reflection, not SF location evidence or a live reflection of the adjacent buildings. Surface-only ranges avoid carrying it through the tunnel. It adds no live probe captures.

Assembly verifies the complete prepared-file graph and copies each prototype once, deduplicating shared textures by hash. Ordinary shared-model placements reuse its geometry and materials. No runtime vehicle special case, new codec or application dependency is introduced. Credits, source pins and material/environment treatments ship in the route owner. City builds now require the saved vehicle pack instead of silently falling back to crude cars.

## Verification and visual review

Canonical verification passes: one launch, two owners/variants, 184 files and 62,585,480 bytes. The preceding `visual-v7` package was 61,409,401 bytes; the complete replacement adds approximately 1.18 MB. This is a pinned-file package total, not browser memory consumption.

The route geometry, scenario, four stops, signals, restrictions, announcements, brightness, scenery window and route acoustics compare identically to `visual-v7`. Train data and every operational/cab/audio asset compare byte-identically; only its `AUTHORING.json` changes to record the new overall source/build provenance. The exact candidate's fixed-step replay completes all four stops in 25,238 ticks / 420.633 seconds, with no missed stops or emergency braking and final stop error 0.155 m. This verifies operation, not visual or listening acceptance.

Matching old/new screenshots and timing were collected in the in-app browser at 176 m, 1280×720, foreground, same tab/camera/cab-hidden settings. Close inspection covered the four model types, and the ordinary cab was also driven. The final Cole Valley cab view was checked at 1915 m. Reflections and lit saved materials were confirmed in ordinary runtime diagnostics during the material trial.

| Foreground inspector measurement | Before, 176 m | Replacement, 176 m | Replacement, 1915 m, cab visible |
| --- | ---: | ---: | ---: |
| Frames sampled | 601 | 600 | 600 |
| FPS | 60.00 | 60.01 | 60.00 |
| Median frame | 16.6 ms | 16.6 ms | 16.6 ms |
| 95th percentile frame | 18.3 ms | 18.3 ms | 18.3 ms |
| Average draw calls | 312 | 363 | 331 |
| Average measured render phase | 2.85 ms | 3.80 ms | 3.93 ms |

These bounded steady-state measurements show the cost on this machine and do not establish mobile performance, streaming worst cases or visual acceptance. Detailed models cost more geometry and draw submission; shared prototypes keep package duplication and repeated geometry uploads down. No audio capture was mixed into frame profiling.

Typechecking passes. Eleven focused tests pass across authored route replay/package guards, saved-prop dependency integrity/traversal/symlink refusal, recorded train sound and geometry finishing. No application files changed, so no application fixture/browser regression is claimed for this content-only fix. The private evidence includes `verification.json`, matching `before-176.png` / `after-176.png`, close views, ordinary cab captures and performance JSON.

The reusable preparation/assembly workflow is documented in [the authoring guide](../../tools/muni-n-judah/README.md#saved-vehicle-prototypes). Source binaries, decoded models, generated reflection maps and screenshots remain ignored. They are authoritative saved assets, not promised regeneration from prose. Visual review must reject conspicuous unfinished props before handoff even when geometry verification and performance pass.


## Rejected visual result

Arthur rejected this replacement as still looking terrible. This report’s passing package/driving/frame checks did not establish visual quality. The four flat-color models remain rejected for close-range photorealism. See [the subsequent one-car photographic study](muni-n-judah-photographic-car-study.md) for the next concrete test; it does not claim a completed fleet fix.
