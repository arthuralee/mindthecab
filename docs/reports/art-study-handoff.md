# Playable art study handoff

Historical checkpoint: Arthur's 25 October feedback identified that this conceptual scene moves the source left-hand platform to the right and removes station-specific artwork. It remains a legacy appearance study, not the layout authority for route remastering. The [source-faithful three-stop completion](island-complete-remaster.md) replaces it in the default remastered service. New work must follow the original route's station side, geometry and identity textures.

This is the small pre-Milestone-3 visual prototype requested after reviewing the generated concept. It adds a dimensional cab and a reference-inspired platform-to-tunnel section to the existing Island Line / A246 simulation. Full M3 remains pending user review.

## Demo

Open <http://127.0.0.1:4173/?look=study>. The normal root URL retains the M2 presentation.

1. Select **Enter cab**, wait for the 15-second dwell, then press **O** to close doors, **C** to release the combined handle to coast, and **D** to increase power. **A** reduces power; **J/K** change braking.
2. Switch **Original / Art study** to compare the same route position. **Cab on/off** changes cab visibility.
3. For a stationary inspection, use **Developer → Reference camera** at 445 m, 505 m or 650 m. This pauses the operational simulation; it does not teleport the train. Resume returns to the actual train position.
4. The enhanced scenery covers approximately 400–850 m. Beyond 850 m, original scenery resumes and the dimensional cab remains. **Reset** restores the starting service state.

## Implemented work areas

The cab uses camera-local geometry with bevelled panels, recessed gauges, three physical live needles (speed, brake-cylinder pressure, main-reservoir pressure), door and emergency indicators, and an animated controller. Calibration, front-face winding, needle depth, viewport framing and resource disposal have automated checks. Physical buttons are visual; the existing keyboard and UI controls operate the train.

The environment follows the imported route's actual track samples, including curves and grades. It includes platform screen-door frames and glass, orange columns, tiled surfaces, rails and sleepers, cable runs, fixtures, and a faceted tunnel lining. Materials use procedural detail plus one generated concrete color texture. Panel triangle winding is tested against the interior camera to prevent the tunnel lining from disappearing through back-face culling.

Integration provides appearance switching, bounded scenery replacement, restored original fog and lighting, compact controls, reference viewpoints, and frame/resource reporting. Appearance changes preserve simulation and audio state. Neither the simulation nor train/audio data was changed for this study. Runtime execution is entirely in the browser; OpenBVE/Mono is not required to play it.

## Verification

- Root review: 83 tests across 16 files pass; TypeScript and whitespace checks pass. Production build passes.
- Browser regression: manual departure through the platform into the tunnel; exact paused simulation/audio preservation across appearance switches; cab visibility; sample boundary; four reset/switch cycles without resource growth; 1920×1080 and 700×700 layouts; no page or request errors; generated concrete verified loaded rather than silently falling back.
- Original M2 smoke and all three original reference viewpoints pass. Root independently exercised departure, appearance switching, driving beyond the sample, and reset, then reviewed the corrected tunnel screenshot.
- Final Chrome 156.0.8078.47 run, after the tunnel winding correction: 1,078 moving frames at 1920×1080, with a 17.0 ms p95 render-loop interval. Paused RAF p95 was 16.7 ms at both 1920×1080 and 700×700. First frame was 1,298.9 ms on the local server; no network throttling was applied. These local measurements are not a guarantee for other devices or network conditions.
- Resource counts remained stable at 3,475 scene meshes (3,116 original, 224 study environment, 135 cab). The study environment has 133,300 triangles. Estimated decoded texture storage is 7,076,496 bytes for the environment and 25,427,968 bytes for the cab, excluding mipmaps and driver copies. These figures do not include the still-resident original content.

## Assets and reproduction

Original downloads remain under `~/Downloads/bve`, reached through the ignored `reference-content/library` link. Mechanically converted M2 assets remain under `public/content/island-line/`; this study adds procedural runtime geometry and the separate optional `public/content/art-study/materials/concrete-v1.png`. Production builds copy these files into `dist/content/`.

Original content, references, generated art and screenshots remain outside Git. See [asset provenance](art-study-provenance.md) for the exact generation prompt, file hash, dimensions and limitations. If the optional concrete image is absent, a procedural material is used; the browser regression intentionally requires the generated image for the reviewed result.

The M2 manifest build ID `2b6ba42ef1adc6ecd9f1` identifies legacy content only. This prototype is identified by its code commits and the generated texture hash; it does not yet use M3's planned versioned override manifest. Run `npm test`, `npm run typecheck`, `npm run build`, then `node tests/browser/art-study.mjs` with the preview server running. Evidence is retained locally under `reference-content/evidence/art-study/`.

## Scope and review gate

This scene interprets the supplied photos; it is not a surveyed historical station or an exact reconstruction of the photographed cab. The generated concept is an art reference, not the runtime background. The playable geometry is deliberately simpler and does not claim the concept's photographic fidelity.

Platform screen doors are static scenery in this study. Local practical lights follow the camera to bound the light count, and cab illumination is fixed. There are no shadow maps or full physical reflections. The sample ends at a hard scenery boundary. Both original and study resources remain resident, so this is not an asset-streaming implementation or a route-wide remaster.

User review should establish whether the cab proportions, forward visibility, platform materials and tunnel darkness are the right direction before expanding the work into M3. Existing sound behavior remains available; this visual study adds no audio remaster or new perceptual validation.
