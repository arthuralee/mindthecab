# Shared brightness for dimensional cabs

25 October 2026. Arthur authorized extending the existing photo-cab brightness effect to 3D cabs, then clarified that a modest BVE-style effect was sufficient. The final change uses existing route cues only. It publishes no new route/train packages, adds no guessed tunnel/station ranges and changes no artwork, geometry, controls, handling or audio.

## Convention and implementation

OpenBVE documents [Track.Brightness](https://openbve-project.net/documentation/HTML/route_csv.html) as a 0–255 cab-brightness control interpolated by track distance. Its [panel documentation](https://openbve-project.net/documentation/HTML/train_panel2_cfg.html) describes ambient brightness affecting the cab and darkening daytime artwork when no night image exists. The existing native-event path remains first priority. This follow-up is a simple exposure approximation, not complete native night-texture blending or new environmental lighting.

All cab renderers now consume the same exposure state. Where native events are absent, an existing saved `scenery.lighting` ambient zone supplies a relative cue, normalized to the brightest ambient level already in that route. The normal 35% floor and short fade remain. Routes with neither cue retain default brightness. In particular, the accepted Island Line remaster already supplies station/tunnel ambient ranges; no separate authoring is needed for its A246 cab.

`cabMaterialLighting.ts` snapshots cab-owned resources once. It adjusts unlit PBR albedo colours and material environment contribution, and scales only lights owned by the saved cab. Exposure is mapped into linear material/light space. Each frame derives values from the snapshots, so dimming never accumulates and daylight restores the original values. Alpha, textures and emissive colours are not changed. Explicitly controlled lamp materials, source state-bound indicators and additive glow are excluded. No route/train identities appear in the renderer.

The source and saved-cab render callbacks receive the same actual camera chainage as the photo cab, including ordinary motion, station jumps and inspection. Legacy and normalized photographic cabs also share the existing-ambient fallback. No world lights or HUD filters are changed.

## Verification and limits

NullEngine tests verify unlit colour/light modulation, exact daylight restoration, no cumulative drift, preserved emission/alpha, unchanged world lights and protected active indicators/additive glow. Shared exposure tests verify native-command priority, existing ambient fallback and default behavior when cues are absent.

Visible-browser evidence is in `reference-content/evidence/cab-3d-brightness/`. The normal Island/A246 package renders at Sheung Wan 445 m, tunnel 700 m and Central 1420 m. Exposure changes 1 → 0.35 → 1; both original cab-light intensities restore exactly and the two material-controlled indicator bindings remain unchanged. Representative A279 and K-Train source cabs load successfully and keep their original material colours on routes that supply neither brightness nor saved ambient ranges. Those source defaults deliberately remain unchanged; this feature does not detect tunnels from mesh names or dark background images.

The browser check is visible route inspection with simulation paused, not a full drive or listening acceptance test. Material/exposure unit tests, project typechecking and the production build passed. The broad run passed 476 tests and hit one catalog identity mismatch while concurrent LT1973 retirement changed the live library; a fresh library/material/exposure run then passed all 14 tests. This is a shared-workspace publication race, not a lighting failure. No source-night images are generated and no native plugins or additional controls are implemented.

Reproduce the bounded review with `BASE_URL=<preview-url> node tests/browser/cab-3d-brightness.mjs` and the focused checks with `npx vitest run tests/cab-material-lighting.test.ts tests/cab-brightness.test.ts`.
