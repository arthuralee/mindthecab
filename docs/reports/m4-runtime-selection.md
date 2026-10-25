# M4 runtime selection and session integration

Date: 2026-10-24. This work connects the validated content library to the browser simulator. `/` opens the library; `?service=<launchId>` resolves a supported route/train combination and loads its manifest, service, train and panel. The loader verifies metadata hashes and rejects unknown selections, mismatched route/train identities, missing files and changed content without silently loading Island Line.

## Runtime behavior

- Four published combinations use their own normalized service and train data: Island/A246, Island/A279, Tsuen Wan/A246 and Tsuen Wan/A279.
- Source cab textures are scoped to the selected train directory. A279 explicitly uses generic instruments because its animated source panel is unsupported. Camera eye and pitch come from presentation configuration; A279's authored generic eye is 2.4 m above rail.
- Conventional audio names resolve only inside the selected train directory. Route announcements retain asset ID lookup. Optional absent departure/equipment sounds are omitted. Initialization errors identify the source asset that could not decode.
- Selected sessions mount the player menu, help, volume/display settings, completion results and replay. Return to the library performs a full navigation. Keyboard driving is blocked while a player dialog is open. Delayed audio initialization cannot resume a service after its resume intent was canceled by blur, pause or reset.
- `?demo=imported`, `?demo=synthetic`, `?look=study` and `?look=remastered` preserve explicit checkpoints. The supported Island/A246 selection also accepts `&look=remastered`. Other selections never apply Island scenery, art studies or remastered acoustics. The Island-only developer signal fixture is disabled on other routes.
- M3 original comparison uses the panel URL and required hash in the delivery manifest, alongside its pinned service and train metadata.

## Full-journey verification build

Production build copied to `/private/tmp/mtrsim-m4-runtime-2006`, served on `http://127.0.0.1:4186`. This frozen copy avoids development reloads during operating tests. Browser: Google Chrome 156.0.8078.47, headless through Playwright, 1440 × 1000 for selection and completion checks.

Runtime bundle: `assets/importedMain-BfHnemlJ.js`; SHA-256 `cd5c68d1dbf3142a76fa6db1293c194357097e542c3e56c8e4166d0eb2d6a021`.

A279 content builds: Island `875a7e845953a97fbf47`; Tsuen Wan `a8b458b83f1c87f78d56`. Source empty Motor2 PCM is represented by a documented one-frame silent runtime WAV; source provenance is retained. No generation was invoked.

Focused unit checks cover selection identity and pinning failures, selected-train audio basename collisions under reversed decode completion, and trains without optional sounds. Production build and type checking passed.

## Browser evidence

The uninterrupted Tsuen Wan/A279 browser service completed at **272.95 simulated seconds**, serving Yau Ma Tei, Mong Kok and Prince Edward. Results paused the completed service; replay reset time to zero, speed to zero, boarding doors open and the served-stop list empty. The final report contains no page or audio errors and 35 decoded audio buffers. Evidence: `reference-content/evidence/m4/completion/results.json` and `results.png`.

The final serialized four-combination manual smoke passed with no page or audio errors:

| Selection | Cab | Decoded audio buffers | Confirmed movement |
| --- | --- | ---: | ---: |
| Island / A246 | Source | 29 | 0.1046 m/s |
| Island / A279 | Explicit generic | 36 | 0.1000 m/s |
| Tsuen Wan / A246 | Source | 28 | 0.1046 m/s |
| Tsuen Wan / A279 | Explicit generic | 35 | 0.1000 m/s |

Final production player/menu/settings checks and delayed/refused audio initialization checks also passed. Fresh library desktop/mobile and paused player screenshots are in `reference-content/evidence/m4/sessions/`.


- `tests/browser/m4-sessions.mjs`: all four combinations, selected train/cab identity, initial pause, boarding guard, door closure, brake release, power, actual movement, decoded source audio/events, restart and library return; invalid selection error and library recovery.
- `tests/browser/m4-completion.mjs`: actual Tsuen Wan/A279 assisted operation to completion, three served stops, paused results and replay reset. Unexpected pauses fail immediately with a report rather than being automatically resumed.
- `tests/browser/m4-checkpoints.mjs`: explicit M2 source checkpoint and M3 pinned Original/Remastered switches preserve the exact operating snapshot. Passed; evidence `reference-content/evidence/m4/checkpoints/results.json`.
- `tests/browser/m4-player.mjs` and `m4-resume-cancel.mjs`: library/menu/settings/restart navigation plus delayed/refused browser audio initialization.

Final operating evidence is recorded under `reference-content/evidence/m4/sessions/` and `reference-content/evidence/m4/completion/`. Earlier failed attempts exposed the empty PCM source and missing optional departure sound; those failures were repaired before the final operating verification.

This verification does not claim a remaster of the additional routes, native animated-panel/plugin compatibility, perceptual audio approval or the broader M4 performance scope. A279 retains an explicitly declared generic cab.


## Isolated generic-cab visual feedback fix

After the complete operating verification above, the generic cab alone was resized. The original 480 × 480 bitmap had inherited the source panel's full-viewport projection. The replacement uses a compact 136 CSS-pixel-high strip, device-pixel backing resolution and placement above the existing lower HUD. Train identity, explicit generic status, speed, power/brake/doors and BC/MR pressures stay within its bounds. Camera configuration, handling, route content, audio and session logic are unchanged.

The final visual build is `/private/tmp/mtrsim-m4-generic-visual`, served for targeted verification on port 4187. Its runtime bundle is `assets/importedMain-C5BhzwdW.js`, SHA-256 `641bc81124db877ba143251d1c0d1dbfe2b0e16584e706cef087affe6e5a45a9`. The earlier uninterrupted full-journey evidence intentionally remains associated with `importedMain-BfHnemlJ.js` above.

`tests/browser/m4-generic-cab.mjs` passed on the final visual build with Chrome 156.0.8078.47. It drove Tsuen Wan/A279 manually until moving, then checked 1440 × 1000 and 390 × 844 layouts at device pixel ratio 2: no canvas clipping, no overlap with the lower HUD and correct backing resolution. Both screenshots show the service unpaused and the track ahead from the unchanged 2.4 m generic eye.

Evidence: `reference-content/evidence/m4/generic-cab-visual/results.json`, `desktop-unpaused.png`, `mobile-unpaused.png`, and matching instrument crops. The production build and type checking passed after this visual-only change; the five-minute operating test was not repeated because the operating code did not change.
