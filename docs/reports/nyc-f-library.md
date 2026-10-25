# NYC F library integration

The library now presents four route cards and six train launches. NYC Subway F selects the original NYCT R46 source cab service, with an orange route accent and a real in-game Coney Island preview. The existing Island Line, Tsuen Wan and partial Island Line remaster entries remain available; `island-line-remastered-a246-remastered` remains the default launch.

`tools/ui/capture-library.mjs nyc-f` captured only the new F preview from the final production runtime. Existing three previews were preserved. The resulting ignored asset is `public/content/ui/library-nyc-f.png`, also copied to the running `dist/content/ui/` without rebuilding or changing the verified runtime bundle. Capture remains an explicit UI operation, separate from content packaging, and does not generate artwork.

Verified with `node tests/browser/nyc-f-library.mjs` against the final production preview on port 4173: four cards, six launches, unchanged default, successful PNG response, R46 selection, matching backdrop and desktop/mobile layout without horizontal overflow. Viewports: 1440×1000, 1440×800 and 390×844. Preparing the F service loaded `?service=nyc-f-r46`, train `r46`, normalized source cab, with no browser page errors. The existing M4 player regression now expects four route cards.

Evidence: `reference-content/evidence/nyc-f/library/results.json` and `selector-1440x1000.png`, `selector-1440x800.png`, `selector-390x844.png`. Desktop 800px and mobile screenshots were visually reviewed. All browser/capture work ran after the runtime agent released the GPU; no concurrent browser journey or production rebuild occurred.
