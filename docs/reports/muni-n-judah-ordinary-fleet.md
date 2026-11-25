# N Judah ordinary-car fleet

24 November 2026. Arthur accepted the white photographic BMW as a useful direction and requested applying it to ordinary cars. This review replaces all 42 parked vehicles with two ordinary body types and four material variants. It is a saved local candidate awaiting visual acceptance, not a claim that the route has reached near-photorealism.

## Candidate

- Library: `reference-content/muni-n-judah/ordinary-fleet-review-v1/`, build `authored-21a0dc379a4f9409e350`.
- Prepared prototypes: `vehicles-v11/`, report SHA-256 `f711ded3d895cd44cd999a85397ebb4364962d1e6f8e7acc569d4f4d96d26f9c`.
- Fleet: 11 white Prius, 12 navy Prius, 11 silver Yaris, 8 burgundy Yaris. All existing parking anchors, positions and orientations are retained.
- In-app review: `http://127.0.0.1:4190/?service=sf-n-judah-sunset-sf-siemens-lrv4`. The user previously requested keeping the review server running.
- Evidence: `reference-content/muni-n-judah/review-ordinary-fleet-v1/`.

## Assets and technique

[Open Robotics' Prius](https://github.com/osrf/gazebo_models/tree/master/prius_hybrid) credits Ian Chen; the [hatchback](https://github.com/osrf/gazebo_models/tree/master/hatchback) credits Nate Koenig. The repository's root license is CC BY 3.0. Original model configurations, OBJ/material files, textures and license are retained with byte/hash pins. Included derivative credits identify both original authors, source links and changes.

Original UV meshes and photographic lamps/tires provide coherent body shape and recognizable details. Four built-in imagegen edits add photographic-style paint, glass and San Francisco facade reflections within the original atlas layouts. These are generated reflections, **not photographs or scans of ordinary parked cars on this route**. Exact prompts, input/output pins and actual 1254×1254 output dimensions are in `content/authored/muni-n-judah/ordinary-vehicles/` and the shipped source-preparation reports. No creative image editing was done with Python or custom image code.

Body UVs and normals remain intact. The Prius's original separate glazing used incomplete UVs because its source material was transparent. Explicit authored per-face UVs map that glass onto the generated window regions; the calibration is recorded in both Prius plans. Glass is opaque, with baked reflections. The invisible 1,302-triangle Prius interior is omitted. Final prototypes are 878 triangles/3 primitives for each Prius and 788 triangles/2 primitives for each Yaris. A shared photo-style surface replaces expensive live reflection capture; identical texture objects/resources are deduplicated. Original material-library paths are ignored in favor of an explicit pinned allowlist.

A first attempt projected two public-domain Prius photographs onto an authored shell. It produced distorted shape and texture seams and was rejected internally. Its inputs, preparation output and rejected plan remain in `ordinary-vehicle-research/`; its one-off generator was removed. Unchanged Gazebo materials and an open-windshield trial were also intermediate studies, not the final candidate. Sketchfab Toyota scans were researched but not downloaded: normal sign-in was required, and the model listings used third-party video photography with unresolved source-image licensing. No access restrictions were bypassed.

## Verification

Canonical verification passes: one launch, two owners/variants, 179 pinned files, 72,507,059 bytes. Every service field except assets/placements is deeply equal to the accepted-direction BMW study. Train data is deeply equal. All non-vehicle placements and every parking anchor are equal; only the vehicle asset selections change. Recorded audio, cab, handling, stops, track, lighting events and other scenery are retained.

The exact saved candidate completes all four stops in the fixed-step replay: 25,238 ticks / 420.633 s, final stop error 0.155 m. Nineteen focused tests pass across OBJ parsing/dependency boundaries, saved-prop integrity, authored packages/driving/rendering and recorded audio preservation. Typechecking passes. This is content-only work; no application fixture regression or new listening acceptance is claimed.

A foreground in-app sample at 193 m and 1280×720 records 600 frames at 59.999 FPS, median 16.6 ms, 95th percentile 18.2 ms, 292 draw calls and average render phase 3.00 ms. This single viewpoint/sample establishes a local performance budget, not all-device performance or visual acceptance. Source meshes remain deliberately compact, and very close views can reveal faceting. Baked reflections cannot move with the observer or exactly match each parking space. Two body types/four variants still repeat; this is an ordinary fleet material improvement, not a surveyed collection of actual street vehicles.

The in-app browser reviewed matched close views at 159/176/193/210 m and the west surface at 1,950 m. Normal Play, door closure, brake release and P2 traction were exercised: speed increased to 19.9 km/h and the next-stop distance fell from 370 to 331 m. Screenshots and the foreground performance result are retained; the normal session is paused for the user's review. No browser error logs were returned. This bounded driving observation supplements the full fixed-step replay and does not establish listening or user visual acceptance.

No application code, full-library activation or hosting publication is part of this work. Earlier review candidates remain available. Temporary rejected-study preview servers were stopped; the final review server is retained under the user's existing instruction.
