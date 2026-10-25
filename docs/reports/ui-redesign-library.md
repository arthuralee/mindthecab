# Simulation front-end redesign

The service library now uses a full-screen in-game backdrop, image route tiles, a selected service title, a simple stop line, and a compact train/appearance/launch panel. Near-white sans typography, charcoal/navy surfaces and lime selection/action accents replace the earlier serif landing-page treatment. Blue identifies Island Line and red identifies Tsuen Wan Line. Compatibility restrictions and unavailable source inventory remain expandable. Existing train combinations, appearance URLs, launch IDs, keyboard semantics and browser test labels are preserved.

The visual references reviewed by the parent task were the [Train Sim World 5 route grid](https://www.trainsimcommunity.com/mods/c3-train-sim-world/c109-other/i5261-tsw5-traditional-chinese-mod) and the [Microsoft Flight Simulator 2024 menu overview](https://fselite.net/content/microsoft-flight-simulator-2024-ui-overview/). Their useful patterns were scenic route imagery, a selected-detail area, compact labels and a clear primary launch action. No third-party imagery is used in the implementation.

## Actual game imagery

`tools/ui/capture-library.mjs` captures our existing running simulator at 1600×1000 after its ready screen, hides interface overlays, and saves the world view to ignored `public/content/ui/library-island.png` and `library-tsuen.png`. Island uses `?service=island-line-a246&look=remastered`; Tsuen uses `?service=tsuen-wan-a246`. The Island image is explicitly captioned **Sheung Wan · Remastered preview**, including while Original is selected. Tsuen's image comes from the actual Tsuen Wan route. Images are optional cached UI previews: if absent, the background and cards retain solid dark surfaces and all text, choices and launches remain functional. The normal build/content packaging does not invoke this capture tool or any generation.

To refresh explicitly: `BASE_URL=http://127.0.0.1:4173 node tools/ui/capture-library.mjs`. Capture output is not tracked or part of remastered manifests.

## Verification

TypeScript check passed. The existing `tests/browser/m4-player.mjs` smoke passed against the redesign: route library, narrow layout, prepare selected service, controls, sound/display changes and reset, resume, Escape pause, restart and return to library. Visual checks at 1280×720, 1440×1000 and 390×844 found no horizontal overflow. Both desktop sizes fit their exact viewport height with launch action visible; the narrow layout scrolls naturally.

Local review screenshots: `reference-content/evidence/ui-redesign/library-1280.png`, `reference-content/evidence/ui-redesign/library-1440.png`, `reference-content/evidence/ui-redesign/library-390.png`. Parent task reviews those images before committing. Player HUD work belongs to the runtime/player work area and is not changed by this library implementation.

Source was reformatted into multiline TypeScript/HTML and CSS after review; typecheck passed again. A browser check blocked all preview-image URLs, verified the launch button remained visible, changed to A279, and observed navigation to the selected A279 service URL. Fallback screenshot: `reference-content/evidence/ui-redesign/library-no-preview.png`; visually inspected as readable.

## Separate remastered content selection

The remastered Island Line is now a separate route card (`island-line-remastered`) paired with the remastered A246 cab train (`a246-remastered`), launching `island-line-remastered-a246-remastered`. The Appearance dropdown and appearance URL parameter are removed. The card and service badge state the bounded 390–870 m remaster, with the rest of the route remaining original. Original Island Line has a distinct original-preview filename and never uses the remastered screenshot as its own scene. The capture tool now explicitly captures the original Island route, separate remaster launch, and Tsuen Wan route; absent previews retain the dark fallback.

The third route card uses a compact desktop stack and a full-width remaster tile beside the two compact original route tiles on narrow screens. The smoke script expects three route choices, the remaster default, and no Appearance selector or `look` query parameter. Typecheck passed after these changes; browser verification awaits the coordinated catalog build and GPU window.

Final separate-content verification: production build passed with final label metadata. Refreshed all three actual game previews, including a distinct Original Island Line capture, then copied these optional images into the preview build. Updated `m4-player.mjs` passed: three route cards; default remaster launch/route/train IDs; switching to Original Island/A246; returning to remaster; no appearance dropdown or `look` launch flag; full menu/settings/restart/library flow. Final screenshots visually inspected at 1280×720 and 390×844; both avoid horizontal overflow and all three cards and launch controls are usable. Desktop document height is 730 px with CTA visible within the 720 px viewport; narrow content scrolls to 1248 px.

Final ignored evidence: `reference-content/evidence/separate-remaster/library/library-1280.png` and `library-390.png`. Separate-original preview is `public/content/ui/library-island-original.png`. Sources and tests are frozen after this verification.
