# Source cab recovery and framing

25 October 2026. This work follows the route-family visual audit, uses saved source files, and performs no creative generation.

## Findings and implementation

The full original Island Line A246 uses a legacy 480-pixel cab. The shared CSS placed every imported panel on A246's old oversized reference plane, cutting off its lower controls. Legacy and normalized panels now fit their actual viewport without changing instrument proportions. Side framing is clipped to the panel height, leaving the forward view above it visible.

A279 and K-Train had saved empty panels and displayed a generic pressure strip because their original `panel.animated` cabs were not imported. The importer now normalizes the installed source's bounded declarative subset: static mesh states, source positions, fixed rotations, linear speed/BC/MR needles, combined power/brake handle, and declared door lamps. Native code and arbitrary source expressions never execute. Empty native lamp-off files remain explicit invisible states; missing meshes and unknown expressions fail recovery instead of creating invented content.

Saved meshes attach to the driver's train frame. The source driver origin includes half the authored car length, matching the native TrainDatParser; a separate driver frame counters camera pitch. Original animated cabs use a 60-degree vertical field of view with the existing 11-degree downward driving view so their gauges fit. Original 2D panels and remastered cabs retain their own renderers. Runtime reports record the actual camera field of view.

The prepared A279 variant reuses the recovered original cab mesh closure and source driver eye while retaining its prepared train physics and recordings. The data-only `recoverPreparedSourceCab` helper runs after bulk family publication and updates panel pins, family identity, camera presentation and the library's former generic-cab description.

Source cab motion damping and native ATS plugins remain unavailable and are disclosed. K-Train's source declares a moving speed needle; painted pressure artwork remains source artwork. Day/night pairs retain their valid daytime textures with an explicit diagnostic.

## Saved evidence and validation

Representative launches:

- Island original: `bulk-route-1d9108616e2c03da-train-island-line-a246`.
- Tsuen Wan original A279: `bulk-route-5ab3ae5f93fe87f6-train-kwun-tong-line-a279-a262`.
- K-Train A301 representative: `bulk-route-84c835ff12ecc7e7-train-tseung-kwan-o-line-k-train-25m-a301-302`.

Ignored evidence lives in `reference-content/visual-audit/`: `island-full-a246-before.png`, `island-full-a246-fitted.png`, `tsuen-full-a279-before.png`, and K-Train source screenshots. Before screenshots use the original live library; recovered cab previews use the private staged library. A Vite server that ignores public-file watches must restart after new asset hashes are published, otherwise its initial public-file index returns the application document for new glTF URLs.

Six saved train configurations were refreshed: A279 and the five installed K-Train pairs. The original source audit passed for 17,733 files; the saved output audit passed for 11,766 files, 64 route results and all 14 train configurations. The narrow staged train overlay retained 256 launch identities and passed canonical family/file verification. The earlier broad staging report's six diagnostic-wording records are superseded by `reference-content/visual-audit/cab-stage-reports/narrow-publication.json`; they were the already-authorized native-plugin recovery disclosure, not new unsupported features.

Focused tests cover source layouts, missing-art fallback, actual A279/K-Train expression normalization, invisible lamp states, native driver offsets, malformed runtime bindings, deterministic train conversion with saved mesh IDs, and prepared-cab recovery preserving physics/audio. TypeScript validation passes. These checks establish mechanical import and runtime integrity; visual and listening approval remain distinct.

The subsequent, separately committed hash-scoped K-Train emergency-pane recovery retains frame/RGB data while removing the reviewed green matte. Its final saved output audit passed for 11,776 files; the source inventory remains unchanged. The final private preview at 60-degree vertical field of view shows both speed and pressure artwork in-frame and the forward track through the repaired pane.
