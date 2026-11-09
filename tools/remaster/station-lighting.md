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

Central's inherited untextured concrete used roughly 2% linear reflectance. The first bake therefore remained too dark. Its reviewed finish maps only matching nonblack structural shades in the explicit source selection to the authored concrete colour, preserving zero-black plinths and adjacent tunnel materials. Optional static wall-wash area emitters illuminate the red walls and concrete. Bake fixtures may specify `energy`, `size` and a world-space `direction`; absent fields preserve the original downward 140 W, 0.16×2.5 m area recipe. These fixtures exist only in Blender, with no traveling runtime light pool.

The shared baker saves diffuse EXRs/raw pixels, independent white-emission coverage masks, per-node UV/geometry data, six HDR probe faces, a reference render, configuration hash, actual device/version and Blender scene. The shared assembler rejects moving-node targets and changed source vertex positions/counts. Finish retains the previous reflection sections and appends one disjoint station section through the separately authorized shared capability. It changes only the selected station's ambient/point-light values; fog, photographic finish and cab brightness remain exact.

Finish then applies the saved static figures and the tested floating-point 3K lightmap filter. Atlas pixels/poses come from existing pinned sources; Blender rig processing and image generation do not rerun. Source 4K bakes remain saved. Every assembly target gets a fresh intermediate directory, so profile/assembly fixes can reuse completed bakes without rewriting them. Actual assembly/preparation tool snapshots should be retained with the study.

The verifier checks the full source/target file pins, exact parent, all earlier evidence files, unselected assets and service fields. It requires the old reflection sections to remain exact and permits only the declared station's lighting change plus the new cube. Original geometry storage, per-primitive coordinates, node poses/hierarchy and moving-leaf mesh identities are checked, with only explicit baked/passenger remaps permitted. Keep its report beside browser evidence. Publication still performs canonical closure, operational, catalog and live-parent guards independently.

Review fixed matching views, both station transitions and a moving pass; inspect glass/door travel through the normal player. Measure after offline baking/builds exit. Record decoded image dimensions separately from measured GPU residency, and include startup/streaming outliers. Stop private previews, remove one-off launchers and unmount a portable Blender runtime when finished. Activate only the completed saved candidate for the user's station review; do not extend the next station before that gate.
