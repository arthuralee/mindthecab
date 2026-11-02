# Island fidelity pilot image inputs

These prompts authored saved material inputs on 1 November 2026 using the built-in ImageGen tool. They are provenance, not a regeneration step in publication. The source concept was an appearance study; this candidate remains pending user visual acceptance. Exact source hashes and selected geometry are in `island-fidelity-pilot.json`.

## Concrete albedo

Create one seamless tileable PBR base-color albedo texture, square, full bleed edge to edge, orthographic straight-on view of dry dark warm-gray cast concrete tunnel wall used in a Hong Kong underground railway station. Realistic fine porous mineral surface, subtle aggregate, restrained old dust and faint natural tonal variation, almost invisible casting grain. Fine scale: image covers 2 by 2 metres of continuous concrete. Uniform neutral flat diffuse illumination, no lighting gradient, no specular highlights, no baked directional shadows, no perspective. No objects, no cracks, no tiles, no panel joints, no screws, no cables, no text, no border, no watermark. All four edges should tile seamlessly. The material is mid gray warm concrete, not nearly black; physical darkness will come from game lighting. Photographic material scan quality suitable for real time game asset.

Saved input: `reference-content/remaster/studies/island-fidelity-pilot-2026-11-01/input/concrete-albedo.png`. Actual dimensions 1254×1254; candidate resampled to 1024×1024. Generated texture, not a scanned or surveyed material. The edge match is approximate and reviewed in the pilot.

## Passenger atlas

Game asset: a transparent-background sprite atlas with EXACTLY SIX separate realistic full-body Hong Kong adult commuters, arranged in ONE horizontal row, evenly spaced in six equal-width cells, no overlap, generous empty transparent space between each figure, all feet on same baseline. Entire bodies including shoes visible with margin above heads and below feet. Each person occupies at most 70 percent of their cell width. Figures similar height, human realistic proportions. Variety: 1 East Asian man in charcoal jacket looking slightly left; 2 East Asian woman in cream cardigan carrying brown tote; 3 East Asian older man gray hair navy jacket; 4 East Asian young woman dark trousers beige coat using phone; 5 East Asian man light shirt with backpack; 6 East Asian woman navy casual outfit shoulder bag. Natural relaxed standing poses waiting for train, looking in varied directions, slight three-quarter views, no walking. Photographic realistic game cutouts, softly warm overhead indoor station lighting, coherent light direction, no floor, no scenery, no text, no borders, no extraneous people. Crisp faces and fabric detail, no stylization. True alpha transparent background.

Saved input: `reference-content/remaster/studies/island-fidelity-pilot-2026-11-01/input/commuters-atlas.png`. Actual dimensions 2172×724 with alpha; candidate resampled to 2048×683. Six equal horizontal cells selected through mesh UVs. Source billboard centers and heights retained; widths narrowed to suit the new artwork. These are static incidental characters, not authentic recorded passengers.

## Designed relief

`author-material-maps.mjs` authored 512×512 concrete and tile normal/ORM maps from its analytic periodic fields. These are designed millimetre-scale relief and roughness, independent of the generated color texture; no scan correspondence is claimed. The command and pinned saved outputs are recorded in the plan and input `maps/provenance.json`.
