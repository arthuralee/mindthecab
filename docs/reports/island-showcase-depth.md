# Island showcase: static passenger depth pass

The subsequent [tunnel horizon correction](island-tunnel-fade.md) retains this pass's assets and operations while changing only the showcase's saved fog/background and far clip. Its newer manifest is the currently installed checkpoint.

Arthur requested continuing the maximum-fidelity experiment on 3 November 2026. This updates the existing experimental **Lighting showcase**; it does not add another library entry or alter the accepted full line, earlier pilot, A246, default or service operations. User visual acceptance remains pending. No production upload is performed.

## Appearance and source

Sixty-four flat passenger cards become solid, posed 3D figures at the same source foot positions: 16 in the 150 m chunk and 48 in the 300 m chunk. Four adult models provide eight relaxed pose variants, with slight height/yaw variation and balanced selection to avoid identical neighbors. The camera can pass their shoulders, faces and backs. The figures are static; there is no animation or runtime skeleton. Their matte illumination and contact shade are authored approximations, rather than new engine lighting behavior.

Models and photographic texture inputs come from [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox/tree/0943055db6ec570bcef9f2c8b41c9e5467c808f9), under its [MIT notice](https://github.com/microsoft/Microsoft-Rocketbox/blob/0943055db6ec570bcef9f2c8b41c9e5467c808f9/LICENSE.md), copied into the package. The selected adults are Female Adult 01/07 and Male Adult 04/10. [Versioned source pins](../../tools/remaster/plans/rocketbox-commuters.json) identify all FBX/TGA URLs, Git blob hashes, SHA-256 values and byte lengths. No new image generation is used for this pass.

Blender 4.5.10 evaluates the two poses offline, preserves source texture regions and simplifies each figure to 2,399–2,400 triangles. Total figure geometry is 153,584 triangles across both chunks, plus the small contact-shade surfaces. One shared 2048² atlas occupies 4,701,302 encoded bytes / 16 MiB RGBA before mipmaps. Hair alpha, repeated UV overscan and atlas gutters are retained. Source track alignment, platform envelope and screen-door bindings remain intact.

## Texture budget and filtering

The selected version resamples the two 4096² diffuse-lighting images to 3072². Their nominal RGBA budget falls from 128 MiB to 72 MiB. Including the new 16 MiB figure atlas, these textures total 88 MiB, **40 MiB below the old lighting maps alone**, before mipmaps. This is a dimension-based budget, not a measurement of total GPU allocation or simultaneous residency. Existing textures and the reflection cube are additional costs.

The 2K experiment softened near lettering and exposed color bands from an 8-bit gamma intermediate. It was rejected before installation. Filtering now uses floating-point linear scRGB and tests both dark-color retention and correct radiance averaging. The selected 3K version retains more near detail; fine source grain is softened, and the original 4K bake remains saved. It is not claimed pixel-identical to 4K.

Master owner storage rises to 283 pinned files / 91,578,894 bytes because original source assets and prior evidence remain pinned alongside the new output. A lower decoded image budget does not mean the entire master package gets smaller or establish a cold-network startup improvement.

## Review and preservation

Private evidence is `test-results/island-showcase-depth/`. Foreground in-app samples use the same 317.5 m camera, cab/HUD off and 1280×720 canvas, with no pending scenery:

| Version | FPS | p95 | Maximum frame | Draw calls |
| --- | ---: | ---: | ---: | ---: |
| Installed lighting showcase, flat cards | 120.03 | 9.9 ms | 10.3 ms | 140 |
| First 3D candidate, retained 4K maps | 120.00 | 10.1 ms | 13.9 ms | 136 |
| Selected 3D/3K candidate | 119.71 | 10.0 ms | 43.0 ms | 136 |

The selected candidate's active index count is 444,360 versus 156,384 for the baseline. These refresh-capped desktop samples demonstrate a runnable local prototype; they do not isolate GPU time, establish mobile performance or explain the single 43 ms outlier. Batching reduces draw calls despite the added geometry. No runtime warnings/errors appeared in the inspected candidate views.

The selected normal player loaded and drove from the siding through Sheung Wan and Central, then stopped under emergency braking at 2072.58 m with 350 kPa brake-cylinder pressure. Moving-frame p95 was 10.2 ms; traversal p95 10.3 ms; maximum traversal streaming frame 96.8 ms; no streaming frames exceeded 100 ms. Runtime/audio errors and delivery failures were empty. Earlier showcase chunks were evicted and three continuation chunks were resident. This deliberately passed scheduled stops and is not a successful timetable replay, listening acceptance or a platform-door motion acceptance test.

A short camera scan from 305 to 316.4 m captures the figures at changing close-range angles (`close-scan-1/2.png`); an additional scan continues into the unchanged tunnel. No figure/shadow transparency or hierarchy failures were observed in those views.

`preservation.json` verifies all non-asset service fields and the catalog are exact, 51 of 53 mesh assets are unchanged, all original material/buffer definitions remain, and 207 non-passenger nodes inside edited chunks retain their mesh/pose/hierarchy. Passenger node poses/names also remain exact; only their referenced cosmetic mesh changes. The two lighting image references are explicitly recorded derivatives. All stops, door bindings, scenario, train, controls and recordings remain unchanged. No `src/` edits are made. The retained station bake/probe predates the new figures, so crowd-dependent light transport/reflections remain approximate.

Sixteen focused figure/filtering/publication tests and typechecking pass. The guarded canonical stage passes with 235 launches, 41 owners, 123 variants and 39,223 pinned files. Tests cover foot anchors, geometry/index validity, character balance, source pixel pins, alpha/gutters/overscan, dark colors, linear radiance averaging and publication/operational guards. The unrelated pre-existing Settings browser-test edits remain untouched.

## Saved output

Study: `reference-content/remaster/studies/island-showcase-depth-2026-11-03/`. Prepared figures: `figures-v2/`, including the exact executed tool source. Selected saved candidate: `reference-content/remaster/candidates/island-showcase-depth-balanced-v6/`, manifest SHA `d83235f4b456b48f5932fe5b5bb6ee02e507d34c6abc9d6b7b682cabfdad368f`. [Plans and workflow](../../tools/remaster/static-passengers.md) separate source preparation, saved authoring and publication.

Its parent target is the previous showcase manifest `e8352e4ec14c789d4d6445c9daef201509cd34888210320146e4999cb7d866d8`. The independent pilot source remains `5d8c4ecbbae7f5ade62573f69e528720991932227e9135094d637213880c6c4b`. The guarded staging/recovery workspace is `stage-balanced-v6/` under the study root; its recovery tree is partial, not a playable library. A distinct new `static-passengers/approval.json` remains pending and retains the source lighting approval separately. Saved outputs are authoritative; publication never reruns Blender or image processing.

Guarded local activation installed this candidate, preserving the catalog byte for byte. Its recovery tree contains the preceding experimental owner and catalog. The normal localhost:5173 server displays the new figures and launches the existing library selection to START with A246 (`installed-317.5.png`, `installed-library.png`, `installed-start.png`); warnings/errors are empty. Temporary previews/caches and the portable Blender mount/download were removed. The user's normal Vite server and saved sources, figures, candidates, captures and backups remain.
