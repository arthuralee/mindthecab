# Saved station lighting layers

Use this workflow to extend an inspected saved remaster while retaining its earlier station assets, source service, train and evidence. It does not publish or change renderer capabilities. The current architectural recipe expects the reviewed 25 m left-platform Island modules; another source layout/side requires geometry review and an adapted recipe. Module/material patterns and identities are offline plan data, never runtime content detection.

```sh
node --import tsx tools/remaster/author-station-lighting.ts prepare \
  <saved-base-candidate> <pinned-station-plan.json> <fresh-work>

blender --background --factory-startup --disable-autoexec --python-exit-code 1 \
  --python tools/remaster/bake-scene-lighting.py -- <work>/bake.json

node --import tsx tools/remaster/author-station-lighting.ts finish \
  <work> <fresh-saved-candidate>

node --import tsx tools/remaster/verify-station-layer.ts \
  <saved-base-candidate> <saved-station-candidate> <new-preservation-report.json>

node --import tsx tools/remaster/route-sibling.ts stage \
  <saved-station-candidate> <fresh-stage-work>
```

The [Central plan](plans/central-lighting.json) pins the base manifest, exact mesh/image inputs, dependency review, saved posters and [prepared figure plan](plans/central-static-passengers.json). Preparation verifies all copied output pins, snapshots the plans, preserves unselected chunks and creates separate glTF bake inputs with source-node/material identifiers. Context chunks close the lighting surroundings without becoming authoring targets. Saved vector surfaces retain the source image envelopes, names, palettes and platform markings. Source node poses, original geometry buffers/accessors and moving-door bindings remain intact; glass is appended to its original moving leaf mesh.

The shared offline coverage helper now samples the **intersection of source floor and ceiling triangles**, including gaps, across the full module width. The two reviewed door rows remain; additional rows fill wider platform sections. Upward area fill illuminates ceiling surfaces, representing reflected fixture light. `station.platformLighting` saves cross/longitudinal spacing, downward energy, ceiling-fill fraction and clearance from existing rows. Defaults are 4×5 m, 140 W, 30% upward fill and 1.2 m clearance; these are artistic bake settings, not measured station photometry. An absent paired footprint or invalid grid fails rather than guessing. Visible extra diffusers are batched saved geometry; all emitters remain offline.

To correct an already saved station without regenerating its surfaces or figures, use `relight` instead of `prepare`, with the [full-platform Central plan](plans/central-platform-lighting.json). This additionally pins the previous bake configuration and current manifest/meshes. It restores only the previously baked static nodes to their retained, source-verified pre-bake mesh indices. Poses, moving leaves and existing 3D passenger meshes stay exact. The new bake retains context and adds full-footprint fixtures. `finish` replaces only that station's existing reflection cube, preserves its range/intensity and other sections, filters the new maps to `lightingAtlasMaxSize`, and skips figure generation. Keep the raw bake and previous pinned files. The preservation verifier supports both new station layers and relighting; a new candidate still needs in-game and user review.

Central's inherited untextured concrete used roughly 2% linear reflectance. The first bake therefore remained too dark. Its reviewed finish maps only matching nonblack structural shades in the explicit source selection to the authored concrete colour, preserving zero-black plinths and adjacent tunnel materials. Optional static wall-wash area emitters illuminate the red walls and concrete. Bake fixtures may specify `energy`, `size` and a world-space `direction`; absent fields preserve the original downward 140 W, 0.16×2.5 m area recipe. These fixtures exist only in Blender, with no traveling runtime light pool.

The shared baker saves diffuse EXRs/raw pixels, independent white-emission coverage masks, per-node UV/geometry data, six HDR probe faces, a reference render, configuration hash, actual device/version and Blender scene. The shared assembler rejects moving-node targets and changed source vertex positions/counts. For a new station, finish retains previous reflection sections and appends one disjoint section through the separately authorized shared capability. It changes only the selected station's ambient/point-light values; fog, photographic finish and cab brightness remain exact.

Finish then applies the saved static figures and the tested floating-point 3K lightmap filter. Atlas pixels/poses come from existing pinned sources; Blender rig processing and image generation do not rerun. Source 4K bakes remain saved. Every assembly target gets a fresh intermediate directory, so profile/assembly fixes can reuse completed bakes without rewriting them. Actual assembly/preparation tool snapshots should be retained with the study.

The verifier checks the full source/target file pins, exact parent, all earlier evidence files, unselected assets and service fields. It requires the old reflection sections to remain exact and permits only the declared station's lighting change plus the new cube. Original geometry storage, per-primitive coordinates, node poses/hierarchy and moving-leaf mesh identities are checked, with only explicit baked/passenger remaps permitted. Keep its report beside browser evidence. Publication still performs canonical closure, operational, catalog and live-parent guards independently.

Review fixed matching views, both station transitions and a moving pass; inspect glass/door travel through the normal player. Measure after offline baking/builds exit. Record decoded image dimensions separately from measured GPU residency, and include startup/streaming outliers. Stop private previews, remove one-off launchers and unmount a portable Blender runtime when finished. Activate only the completed saved candidate for the user's station review; do not extend the next station before that gate.
