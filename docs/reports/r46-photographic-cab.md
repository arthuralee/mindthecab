# R46 photographic cab with upper extension

25 October 2026. Arthur rejected the simplified dimensional R46 preview and asked to retain the original photograph: “the original one doesnt look bad at all tbh. just needs to be extended upwards”. Both existing remastered formation IDs now use the source photographic cab with a 240-pixel upper extension. The original train family remains untouched. No runtime, schema, route, physics or audio changes were made for this remaster.

## Saved artwork and scope

The source image is `public/content/trains/r46/assets/fd2d7b70f3498a826ac8306b4e315bf8ad7fd6145afbcedb7e5c9e74d5a3b0fb.png` (1280×720). The console, paper, handwritten 5930 plate, switches, door lamps, pressure gauge, MPH digits and controller sprites retain their source positions, scale and artwork. The authoring tool and publisher independently verify every lower source RGBA pixel is unchanged in the new 1280×960 image. The live renderer continues to apply the source blue transparency key; the added upper openings have saved alpha transparency.

The built-in `image_gen.imagegen` tool produced a photographic upward outpaint, saved as `reference-content/remaster/candidates/r46-photo-v4/imagegen-outpaint.png`. Only its upper quarter is used. The generated lower interpretation is discarded. The offline assembler registers four window edges to the original pillar perspective, adjusts low-frequency colour at the join, and blends a short mirrored source-edge guard into the added rows to retain source grain. The original lower image is then copied unchanged. This corrected a visible join in earlier private iterations without altering the source console.

The final saved asset is `reference-content/remaster/candidates/r46-photo-v4/background.png`, 1280×960, 1,977,394 bytes, SHA-256 `52df0f7ec5ee0180a6053a1f20accb344b5d59d1ff2d230594df779b54aa5f2e`. The exact generation prompt is versioned in `tools/r46-remaster/photo-prompt.txt` and copied into candidate provenance. Candidate JSON locks each source train/panel and the original photograph. The saved approval record remains `awaiting-user-visual-review`; successful checks do not approve the new artwork. The inferred upper framing is not recovered historical photography. Original image resolution and native ATS/rain/wiper/night/damping limitations remain.

Panel height grows by 240 pixels, with the existing supported `width-bottom` fit. Each original display position shifts by that same amount, so bottom alignment keeps instruments and the console at their previous screen positions. The upper extension fills the previously bare strip in taller supported frames and crops naturally in 16:9. No extra opaque header or new controls obstruct the windshield.

## Publication and preservation

`tools/r46-remaster/photo.ts` consumes saved artwork, creates an independent `r46-remastered` family and copies its complete original asset closure with owner-local URLs. Its two IDs remain `train-r46-2014-4-car-remastered` and `train-r46-2014-8-car-remastered`, with exact `remasterOfTrainIds` pointing to their retained original configurations. Source operating data and sound bytes are unchanged; only the train identity/name and photographic panel presentation change. The old dimensional cab is absent from the replacement owner. Its saved candidate and the previous published family remain recoverable privately.

Normal `publish.ts` publication now selects the photographic treatment. The historical dimensional builder remains explicitly named for recovery; packaging never runs authoring or generation. Missing art, stale source locks, changed lower pixels, changed live catalogs/owners and lost compatible pairings stop publication.

The reviewed build `b21b53107dc03ab8eb22d25a` was reproduced before activation. A matching build and current catalog/owner snapshot were required immediately before swapping only the R46 remastered family and its catalog metadata. Activation evidence and the partial previous-family backup are in `reference-content/r46-photo-publication/publication-DCyA1r/`. The backup is not a complete library. All 256 authored service IDs and 74 inherited remastered pairings remain. Verification covered 15 owners, 71 saved variants and 10,344 pinned files. Route and unrelated train owner manifests retain their exact snapshot hashes.

## Review and checks

Final visible-browser evidence is in `reference-content/evidence/r46-photo-v4/`. The check loads both formations, an original route and the existing scenery-remastered route; it checks live transparent windows and framing at 1440×900, 1280×960, 1280×720 and 390×844. It exercises keyboard/mouse braking, door closure, power and a bounded manual departure, with no page errors. The screenshots are running game captures, not generated mockups. This is a presentation/load/control/departure regression, not a full-route or new listening acceptance test.

All 462 tests across 91 files passed during this work area. After the final seam correction, the 37 focused photo/configuration/dimensional-publication tests passed again, together with project typechecking and standalone offline-tool typechecking. Unit checks cover exact source pixels, projection alignment, transparent apertures, source handling/audio preservation, independent owner pins, deterministic output and stale/altered inputs. The production build passed.

Reproduce publication with `node --import tsx tools/r46-remaster/photo.ts` for private staging and verification, or add `--activate` for scoped activation. Run the visible check with `BASE_URL=<preview-url> EVIDENCE_DIR=<new-evidence-folder> node tests/browser/r46-photo.mjs`. Restore saved candidate files if absent; do not regenerate artwork during ordinary packaging.
