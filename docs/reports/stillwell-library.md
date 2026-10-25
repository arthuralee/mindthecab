# Stillwell scenery candidate in the service library

The library adds **F — Remastered** as a separate route card (`nyc-f-remastered`) and prepared service (`nyc-f-remastered-r46`). It uses the source R46 train, cab and audio. The original F service remains separately selectable; the default remains `island-line-remastered-a246-remastered`. The catalog contains five route cards and seven launches. There is no Appearance toggle.

This candidate replaces three saved Stillwell scenery modules only. The card labels the partial scope and original continuation; the briefing retains the candidate review status and source cab/audio limitations. This does not establish a complete F route remaster or final user approval. The saved package's explicit review record governs approval.

Route metadata supplies the new card's preview, theme, scope note and badge. Existing route presentation remains the fallback for the saved original builds. Desktop cards use compact image-and-label rows; mobile keeps the two-column list with full-width remastered cards. The service preparation button remains below the briefing and can be reached by normal page scrolling.

The preview capture command is `BASE_URL=http://127.0.0.1:4173 node tools/ui/capture-library.mjs nyc-f-remastered`. It captures only the new image, preserving all existing previews. The source is the actual final route renderer at a paused 1000 m inspection camera with the cab hidden, rather than the service start or a concept viewer. The caption identifies the Stillwell scenery inspection view. Metadata is saved under `reference-content/evidence/nyc-f/stillwell-library/preview.json` alongside selector screenshots and browser results.

Verification completed against the final production renderer on 25 October 2026:

- TypeScript and production build pass. The existing large-bundle warning remains.
- `tests/browser/nyc-f-library.mjs` passes at 1440×1000, 1440×800 and 390×844. All five desktop cards fit inside the viewport. Mobile uses normal page scrolling to reach the fifth card, briefing and preparation button; no horizontal overflow. Captures were visually inspected at all three sizes.
- The selector confirms seven launches, unchanged default, all existing route/train selections and preview paths, the new actual-renderer preview, candidate/source wording and no Appearance selector. Preparing the new service loads route `nyc-f-remastered`, launch `nyc-f-remastered-r46` and the source `r46` normalized cab with no browser page errors.
- `tests/browser/m4-player.mjs` passes for the existing default Island Line remaster, including controls, settings reset, pause/resume, restart and return to library.
- `tests/library.test.ts` passes, including identity/namespace checks and ordinary-control completion of all seven catalog services.

The captured 1600×1000 preview is `public/content/ui/library-nyc-f-remastered.png`, copied into the production output after capture. All four existing preview files were preserved. The preview shows the saved canopy/platform treatment and the original adjacent train exterior; it is an inspection view behind the starting cab position, not a promise of the service-start composition. Runtime/full-drive and saved-asset coverage evidence is recorded separately in the Stillwell runtime and integration handoffs.
