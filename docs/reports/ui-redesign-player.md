# Player UI redesign

Date: 2026-10-24. Selected library sessions now use a compact game HUD consistent with the redesigned library: charcoal/navy panels, near-white type, lime actions and blue/red route accents. DIN Condensed/Bahnschrift headings are paired with Helvetica Neue body text.

## Changes

- One translucent top ribbon carries route/train identity, the boarding/next-stop objective, distance, departure guidance, current speed and speed limit. Timetable and source-signalling diagnostics move into Developer tools.
- Live power, brake, door and stop-error states sit beside the slim bottom command cluster. All existing on-screen and keyboard commands remain available; mobile commands wrap into two rows.
- A279's generic cab is a 32-pixel pressure strip with explicit generic identity and BC/MR values. Speed, handles and doors use the shared HUD, removing the duplicate central instrument card.
- Ready, pause, controls, settings and results use a full-height left menu rail with condensed sans headings and lime primary actions. The native dialog still traps focus. Existing resume intent and dialog epoch guards are retained.
- The visual changes are scoped to `.imported.player-session`. Explicit M2/M3 checkpoints keep their existing layout. Source cab artwork, route/train data, physics, audio and camera configuration are unchanged.
- Mounting reuses the existing live elements and IDs; disposal restores moved nodes, diagnostics, summary text and route metadata before removing the new wrappers.

The only imported runtime hook is the route ID supplied to the presentation layer for the line accent.

## Verification

Production build and type checking passed. The parent independently ran all 127 unit tests successfully. Browser verification used Google Chrome **156.0.8078.47** against the final production preview on port 4173.

`tests/browser/ui-redesign-player.mjs` passed normal Island/A246, remastered Island/A246 and generic Tsuen Wan/A279 at **1280 × 720**, **390 × 844** and **320 × 720**. It verifies no horizontal overflow, visible control bounds, a compact top HUD and unpaused operation. Measured top ribbon height is approximately 88 pixels desktop, 125 pixels at 390 and 140 pixels at 320; the bottom control/state group is 52 pixels desktop and 130 pixels mobile. The normal service also completed a real keyboard departure: doors closed, brake released, positive power and forward movement.

`tests/browser/m4-player.mjs` passed the library → ready → controls → settings → resume → pause → restart → library flow, including volume/quality persistence and reset. `tests/browser/m4-resume-cancel.mjs` passed delayed/canceled and refused audio initialization with the paused dialog preserved.

No full-service test was repeated because the operating simulation and audio implementation did not change. The prior successful 272.95-second Tsuen Wan/A279 full journey remains documented in `m4-runtime-selection.md`.

## Evidence and final build

Evidence directory: `reference-content/evidence/ui-redesign/player/`.

- `results.json`: all nine normal/remastered/generic viewport checks and the normal departure snapshot; no page errors.
- `{normal,remastered,generic}-{desktop,mobile,compact}.png`: unobstructed live HUD screenshots.
- `{normal,remastered,generic}-ready.png`: the new ready menu.
- `normal-departed.png`: actual keyboard departure.

Final runtime bundle: `assets/importedMain-BpJh9Bdp.js`, SHA-256 `7862a6594ed8048fd5e537311b1d67e8e175a3c6e3fb206e175ed49cae9ce998`.

Final player CSS: `assets/importedMain-B3GlFMwA.css`, SHA-256 `ce874686a6c84f993263963bd49741408fe35b6ddc8e7679832728e053855471`.
