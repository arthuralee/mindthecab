---
name: author-route
description: Build an original train-simulator route and train package from maps, photographs and recordings, starting with an early drivable section. Use for new authored content in mtrsim; use remaster-route for improving an existing imported package.
---

# Author an original route and train

Bare paths are relative to this repository. Read the [content workflow](../../docs/content-workflow.md), [tool index](../../tools/README.md) and [browser review guide](../../tests/browser/README.md) before selecting implementation commands. Use the ordinary catalog, packages, simulation and renderer. Keep identities, geography, handling, scenery and sound decisions in authored data and offline tools. An original route does not justify route-specific application branches. Assess unsupported shared capabilities through the existing workflow rather than silently substituting behavior.

## Choose a useful first drive

Establish the route section, vehicle generation, direction and the user's strongest priorities. Infer routine choices from available context. Pick a short section with characteristic transitions and a few stops so the user can judge driving before extensive polish. Static traffic, approximate handling or deferred audio are useful scope choices when accepted for that task, not defaults for every route.

Make the first candidate launch through normal selection with a cab, stopping positions and usable controls. Review it early. Direct subsequent effort toward what the user finds unconvincing instead of completing every asset to the same detail level.

## Research the railway as several linked problems

- Use published route geometry and stop coordinates as alignment anchors. Record direction, coordinate units, projection, start/end extent and the transformation to track distance. Smooth corners offline and check the integrated track against geographic endpoints. Map shape alone does not establish grades, tunnel boundaries, platform side or operating restrictions.
- Find photographs or ride footage for the sequence of streets, stations, portals and landmarks. Distinguish measured or published facts from inferred dimensions and artistic approximations. Preserve source URLs and consequential observations in authored provenance.
- Confirm the exact train generation and formation. Manufacturer dimensions and actual cab photographs are better starting points than generic tram imagery. Separate physical dimensions from authored acceleration/braking parameters and unsupported systems.

Prioritize the sequence and proportions of recognizable features: approaches, street width, track curvature, grade, portals and emergence into a different neighborhood. A route can read correctly with modest detail when these relationships work. Conversely, detailed generic buildings cannot repair an incorrect alignment or missing landmark.

## Spend detail where the driving view benefits

The cab occupies a large fraction of the screen for the whole drive. Inspect existing photo-cab implementations before inventing a new presentation. Photographic or photographic-style bitmap artwork can provide convincing plastic, metal, fasteners and wear; use transparent windshield openings and existing live instrument bindings. Author exact digits, labels and operational signs separately. Check their placement and readability at the actual viewport. Distinguish static artwork from working controls, and generated interpretation from actual photography.

Use rectified facade imagery and surface textures on simple dimensional shells where they improve the view. Give bay windows, corners, cornices and portals enough geometry to retain depth in motion. Check material scale, atlas cropping, UV joins, lighting and conspicuous repetition. Generic repeated facades are useful early coverage; place-specific buildings and intersections are a later fidelity pass when that matches the user's priorities.

Use image generation for suitable bitmap assets, with the available image workflow. Save actual outputs, dimensions, hashes, complete prompts and reference roles. Packaging consumes those saved files; it never reruns generation. Exact geometry, instruments and lettering usually belong in code or authored vectors rather than generated pixels.

## Author sound from operating evidence

Confirm the vehicle and recording conditions using source imagery and timing. Identify traction, rolling, braking, door and warning events separately. A real train recording is not automatically an isolated component recording: platform perspective, pass-by movement and background noise remain in the excerpt. A magnetic-pickup inverter recording is a different measurement from airborne sound. Record such distinctions instead of calling every recording authentic cab acoustics.

Use explicit source hashes and excerpt times. Reuse `tools/audio/prepare-recorded-clips.ts` for filtering, levels, fades, periodic loop conditioning and verified FLAC output; use `tools/content/recorded-train-audio.ts` for saved clip validation, roles and motor curves. Inspect their current schemas before authoring a new policy. Keep downloads and clip preparation separate from package assembly.

Tune sample changes, speed-dependent pitch, powered/coasting/braking levels and silence at rest through existing bindings. Check which running index the ordinary player and replay actually request. A closing-door sound may accompany an instantaneous state change without implementing a physical closing delay; disclose that distinction. Use supported route acoustics for tunnel transitions when helpful. Announcements are a separate scope decision.

Inspect clipping, nonfinite samples and loop joins, then capture actual browser playback through departure, motion, braking and doors; check horn separately if the replay does not exercise it. Transcription can assist speech screening but can hallucinate words over tones. Objective metrics and a successful decode do not establish listening quality. Save provenance and distinguish local review from any later redistribution clearance.

## Save and verify each candidate

Build into a fresh complete isolated public root. Keep reviewed candidates immutable, including their exact saved artwork and audio. Refuse missing, changed or escaped inputs; do not silently regenerate or substitute them. Keep generated media, research and captures in the established ignored locations and version the authored plans, reusable tools and durable reports.

Treat these as separate evidence:

- Canonical package verification establishes pins, ownership and dependency closure.
- A fixed-step full-service drive establishes stops, completion and handling behavior under that replay.
- Normal in-game launch and views in motion establish actual cab/scenery loading and presentation at the checked locations.
- A browser audio capture establishes decoded playback and exercised sound roles.
- User visual and listening feedback establishes acceptance only within what was reviewed.

When changing appearance or sound after a successful drive, compare route operations and train handling against the prior saved candidate. Use representative views at portals, stops and neighborhood transitions; report what remains approximate. Keep audio captures separate from rendering performance measurements.

Use a separate ignored Vite cache (`preview.ts --cache-dir <directory>`) for concurrent previews if dependency/shader imports conflict. Respect the user's browser choice and preserve their active driving tab; a separate candidate tab avoids resetting their session. Existing server-retention authorization remains applicable. Follow repository cleanup and publication rules; an early isolated preview is not an installed-library or hosting release.

## Existing worked example

Read [N Judah authoring](../../tools/muni-n-judah/README.md) when adapting the first implementation. `tools/authored/alignment.ts` and `geometry.ts` provide reusable geographic/mesh helpers; the N Judah builder contains route-specific scenery recipes and is not an arbitrary-route converter. [First-drive evidence](../../docs/reports/muni-n-judah-first-drive.md) and [recorded sound evidence](../../docs/reports/muni-n-judah-train-sound.md) explain the decisions and limits. Their exact chainages, asset hashes, sound mix and review status belong to that example and must not become defaults for a different railway.
