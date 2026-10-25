# F line station jump freeze

Investigated 25 October 2026 against the live saved content library.

## Reproduction and cause

The full F variant `bulk-route-08e23b193acff69f-train-r46-2014-8-car` has 29,605 scenery placements. At Coney Island its initial window contained 1,173 placements and 143 loaded assets. Selecting **Stations → West 4th Street** blocked the browser inside the click for longer than the 30-second reproduction timeout. The existing station browser check exercised only the three-stop Island Line checkpoint.

A Chrome debugger interrupt during the hang showed this stack:

`SceneryWindow.update → remove → node.dispose → mesh.dispose → light.includedOnlyMeshes.splice → light._resyncMeshes → mesh._resyncLightSource`.

The renderer populated Babylon's `includedOnlyMeshes` with the initial scene's meshes. Babylon hooks mutations of that array: disposing each listed mesh removes it and rescans all remaining scene meshes for lighting. A station jump disposes a large window synchronously, multiplying those scene-wide scans. Saved PBR scenery additionally reassigned a shared mutable mesh array to multiple lights, installing repeated mutation hooks as placements loaded.

## Change

The renderer now classifies saved PBR scenery with a dedicated light layer bit. The legacy light excludes that bit; the saved daylight lights include it. Source meshes retain the normal light layer, and tagged saved meshes retain their camera-visible bits. Saved instances and their source meshes both receive the tag. This removes the lighting membership arrays and their disposal rescans while preserving the intended light separation for newly streamed scenery.

Route, train, timetable and asset packages are unchanged by this fix. Long jumps still fetch destination scenery through the existing delivery hold. The existing slow-frame safeguard can open the pause menu while software WebGL compiles or renders the newly loaded scene; that menu remains interactive.

## Verification

- The original reproduction's click returned in about 1.45 seconds after the fix; the station loading dialog closed in about 4.28 seconds. These are local observations, not performance budgets for other hardware or routes.
- Two NullEngine regression tests verify source/PBR/instance light separation and camera visibility, and verify that disposing 100 mixed scenery meshes causes no light resync calls on a retained mesh.
- The focused scenery-lighting, scenery-window and service suite passed: 25 tests. Typechecking and the production build passed.
- The existing Island Line station-jump browser test passed, including station state, forward/backward jumps, shortcut isolation and menu navigation.
- The full F browser regression passed all three jumps: West 4th Street (3.00 seconds to close the dialog), 179th Street (4.60 seconds), and backward to Coney Island (1.99 seconds). Each destination finished streaming without delivery/session errors, preserved stopped arrival state, and allowed subsequent station/pause menu navigation.
- The full test run passed 388 tests and failed one unrelated remaster-publication assertion (`tests/library-remastered.test.ts:41`): concurrent train-retirement work changed the original launch's train ID from `a246` to `a246-remastered`. A direct rerun reproduced that assertion independently of the renderer.

The full F browser regression is `tests/browser/station-jump-f-line.mjs`. It exercises West 4th Street, 179th Street and a backward return to Coney Island; requires complete destination streaming; checks stopped arrival state, delivery/session errors and responsive menu navigation. Its local screenshots and timing results are saved under ignored `reference-content/evidence/station-jump-f-line/`.
