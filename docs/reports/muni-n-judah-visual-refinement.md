# N Judah city-data visual refinement

23 November 2026. Arthur requested a drastic visual upgrade toward photorealism using online topography and visual cues, then explicitly requested an Astra subagent brainstorm about performance-conscious techniques. The selected isolated candidate is `reference-content/muni-n-judah/visual-v7/`, build `authored-7a0e76bf8f6e50c4bf19`, awaiting user visual review. It uses the existing shared runtime and standard saved glTF/content fields.

```sh
node --import tsx tools/content/preview.ts reference-content/muni-n-judah/visual-v7 4193 --isolated
```

Open `http://127.0.0.1:4193/?service=sf-n-judah-sunset-sf-siemens-lrv4` in the in-app browser. The previous session's explicit authorization to keep the review server running applies. This preview does not install content into the main library or publish hosting.

## Data and visual construction

The private bounded extract at `reference-content/muni-n-judah/research-visual-2026-11-23/` contains exact request URLs, metadata and raw JSON from DataSF:

- [Building footprints](https://data.sf.gov/d/ynuv-fyni): SF16 polygon outlines and published median heights, 3,822 records in the geographic research bounds.
- [Elevation contours](https://data.sf.gov/d/6d73-6c4f): 361 five-foot contour features in San Francisco Elevation Datum, converted to meters for relative scenery relief.
- [Street centerlines](https://data.sf.gov/d/3psu-pn9h): 315 active segments, used for cross streets and openings.
- [Current street-tree inventory](https://data.sf.gov/d/tkzw-k3nq): 4,099 bounded records, deduplicated spatially; this replaces reliance on the archived tree feed. Inventory positions and conditions remain imperfect observations.

`tools/authored/city-context.ts` projects this extract into the retained railway frame, filters the working context and pins all four source files. The prepared context (1,588,539 bytes) contains 1,254 building records, 1,293 deduplicated tree records, 116 street segments and the contour network. `content/authored/muni-n-judah/visual.json` pins its exact SHA-256 and the original alignment plan. Final scenery selects 880 buildings, 820 trees including authored park/hill supplements, 42 static vehicles and 58 streamed city chunks, alongside four retained stop assets.

The [east-portal reference by Mark Kavanagh](https://ktransit.com/transit/NAmerica/uscalifornia/sanfrancisco/muni/metro/Photos/sfo-lr-N-SunsetE-121514-03.jpg) establishes terracotta surfaces, descending cut walls, fencing and the overhead assembly. [SFMTA's west-portal photograph](https://www.sfmta.com/sites/default/files/pictures/120723_049_SunsetTunnel.jpg) establishes pale molded concrete and the inset tunnel/date panel. Both are saved and hash-pinned as reference only. Wikimedia download endpoints returned 429; the available photographer/operator images were used instead. An OSM endpoint failed TLS; official city centerlines supplied the street data.

The scene now uses continuous facade UV projection over small footprint bay faces, separate siding and shallow closed bay returns, selected side-window detail and photographic commercial fronts around Carl/Cole. Ground includes contour-derived cross-slope and the hill above the tunnel, tied to the existing railway datum; cut shoulders and cross-street surfaces join the drivable street. Distinct portal geometry replaces the earlier freestanding block treatment. Photographic masked foliage, textured ballast/grass, a saved cloudy panorama, detailed rails/wires and shaped vehicle bodies replace the broadest placeholders.

Six new built-in ImageGen outputs—`facades-detailed.png`, `shops.png`, `foliage.png`, `ballast.png`, `grass.png`, `sky.png`—are saved in `reference-content/muni-n-judah/materials-visual-v1/`, alongside retained cab/asphalt/concrete/siding. Exact complete prompts, output dimensions and hashes are versioned in `materials-visual.json` and packaged as `MATERIALS.json`. The new imagery is photographic interpretation, not photographs of the exact addresses. Foliage has actual alpha and uses masked materials; assembly consumes saved files and never regenerates images.

## Techniques and performance

The authorized Astra review recommended three immediate content techniques: correctly scaled facades/closed reveals, illumination and contact shade baked into opaque receivers, and exact vertex welding with smaller indices. It also identified the tree/roof silhouette through a portal as a stronger identity cue than more masonry polygons. Those recommendations informed the saved scene. They were assessed against the actual renderer and authoring code; the subagent made no source changes.

`tools/authored/finish-geometry.ts` saves linear illumination in normalized RGBA8 `COLOR_0`, welds exact position/normal/UV/color tuples and uses 16-bit indices where eligible. It preserves UV and normal discontinuities, triangle order and position precision. Tunnel wall attenuation includes warm fixture bands and portal spill; opaque roadway receivers carry soft parked-vehicle contacts and facade bases receive a shallow darkening. Masked foliage, shared atlases and material batching limit draw overhead. The saved PBR scene uses existing ACES/exposure/contrast, half-resolution eight-sample AO and a shared headlight. These are authored visual approximations, not a path-traced light bake.

Final geometry before compaction: 856,380 rows / 30,829,680 bytes. Saved result including vertex colors: 640,557 rows / 24,743,364 bytes, about 19.7% smaller. Package closure: 164 files / 61,409,401 bytes. New textures increase memory/download cost; desktop measurements do not establish mobile performance.

Foreground, same in-app tab and 1280×720 viewport, 600-frame samples:

| View | FPS | p95 interval | Draw calls | Mean render work |
| --- | ---: | ---: | ---: | ---: |
| Saved sound baseline, 425 m | 60.00 | 17.5 ms | 585 | 5.15 ms |
| Visual v7, 425 m | 60.07 | 17.7 ms | 217 | 2.50 ms |
| Visual v7, 1915 m | 60.00 | 17.7 ms | 292 | 3.39 ms |

The display cadence is approximately 60 Hz; these samples show fewer calls/render work with similar frame intervals, not a doubled frame rate. Static samples exclude simulation, audio and streaming. A separate in-app scanner sweep from 425 m to the full 2290 m endpoint at 500 m/s completed at Ready with no captured browser errors. This is a stress/navigation check, not measured full-drive frame-time acceptance. Endpoint AX evidence and error log are saved; no unsupported detailed streaming-time claim is made.

## Verification and remaining limits

- Typecheck and 13 targeted tests passed: authored route/package checks, recorded sound ownership/guards, exact indexed geometry preservation, UV seams, packed illumination and bounded contour interpolation.
- Canonical closure passed for the exact saved final candidate. Fixed-step driving served all four stops in 25,238 ticks / 420.63 seconds, no misses or emergency, final alignment error 0.155 m.
- Route geometry, scenario, stops, restrictions, signals, announcements, acoustic environment and cab brightness match `early-sound-v2`. The complete runtime train document and train asset map also match. The current importer had changed default motor-brake delay interpretation since the first drive; the offline builder explicitly retains the original authored 0.2/0.15-second delays so a visual rebuild cannot change handling.
- In-app matching views at Duboce Park, inside the east tunnel approach and Carl/Cole; ordinary player startup/departure are checked separately from the simulation replay. Evidence is under `reference-content/muni-n-judah/review-visual-v7/`, including `verification.json`, `performance-*.json`, screenshots and browser errors.

This is a substantial data-guided visual refinement, not completed photogrammetry or a surveyed digital twin. Rounded railway anchors require local footprint clearance/datum adjustments. Front elevations and shop identities are interpreted, roof triangulation is simplified, parked vehicles are basic dimensional models and trees remain crossed photographic planes. Contact/fixture shading is approximate. Close-up car/foliage quality, local architectural variety and additional measured lighting are the clearest remaining improvements. User visual acceptance is pending; do not label the candidate near-photorealistic solely because the textures or frame-time checks passed.

No application code, live catalog, production hosting or main installed library was changed. No one-off authoring/preview scripts were retained. Saved raw GIS data, images, research, candidate trees and evidence remain private ignored assets; reproducible preparation/assembly and provenance are documented in the [authoring guide](../../tools/muni-n-judah/README.md).


## Superseded vehicle review

Arthur rejected the generated cars after this scenery review. The visual-v7 cars are not accepted quality. All 42 have since been replaced with saved licensed vehicle prototypes; see [vehicle replacement](muni-n-judah-vehicle-replacement.md) for matching views, source rights, costs and the current review candidate.
