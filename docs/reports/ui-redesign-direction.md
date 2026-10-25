# Simulator interface redesign

Requested after the M4 content/player increment, 24 October 2026. Scope: service library, selected-session HUD and menus. Route geometry, saved remasters, operating rules and sound content remain outside this design pass.

## Screenshot references inspected

- [Train Sim World route selector](https://www.trainsimcommunity.com/mods/c3-train-sim-world/c109-other/i5261-tsw5-traditional-chinese-mod): inspected its route-grid screenshot in the browser. Image-led route tiles, a distinct selection/details region, compact navigation and consistent focus treatment.
- [Train Sim World 6 HUD](https://www.pushsquare.com/reviews/ps5/train-sim-world-6): inspected the linked 3840 × 2160 cockpit screenshot. Narrow transparent operating ribbon, close grouping of speed/limit/objective, and most of the viewport reserved for the cab and railway.
- [Microsoft Flight Simulator 2024 UI overview](https://fselite.net/content/microsoft-flight-simulator-2024-ui-overview/): inspected its main-menu screenshot. World imagery dominates the scene, while compact image tiles and restrained typography make the available actions clear. The article labels these images work in progress; they are design references rather than claims about the latest shipping interface.

## Adaptation

Use our own game captures, compact route selection and briefing, clear sans-serif typography, charcoal surfaces, white operating information and lime selection/action accents. Blue/red line identifiers distinguish the two available routes. Remove the previous large serif heading and editorial landing-page layout. Keep important compatibility notes available without placing technical explanations in the primary flow.

During driving, consolidate information at the viewport edges and remove the duplicate central generic-cab speed panel. Preserve doors/brakes/power, departure guidance, pressure readings, pause/settings, control help, completion and replay. Keep focus indicators and readable small-screen layouts. Legacy checkpoints retain their operational behavior.

Reference screenshots are inspiration only. They are not copied into game assets. Locally captured imagery remains outside Git and is reproducible through the documented capture tooling; the library must still work when preview images are absent. No generative remastering runs during ordinary builds.

Implementation and verification details: [library](ui-redesign-library.md) and [player interface](ui-redesign-player.md).

## Review evidence

Root inspected the actual reference screenshots in the browser before delegation, then reviewed the implementation screenshots and code changes. Library layout passed at 1280×720, 1440×1000 and 390×844; the desktop launch action fits within the viewport. Optional-image failure retains readable choices and a working launch. Root independently reran the complete unit suite: 127 tests across 28 files passed. Original and generated content remains ignored by Git.

The library and player changes are separate work areas. This visual pass does not repeat the earlier full service replay or assert a new performance/browser release gate; the operating code and source content were not changed. Current browser interaction and visual checks are recorded in the two implementation reports above.

Root final hands-on review used the production preview at 1280×720 in the in-app browser: selected Island/A246 with Remastered appearance, entered the redesigned briefing, began the service, closed doors after boarding, released brakes and applied power using the on-screen controls. The HUD showed forward movement at 21.2km/h toward Central. Pause and return to the library worked. The final remastered cab/HUD and library were visually inspected; the library remains open as the demo entry point at http://127.0.0.1:4173/.
