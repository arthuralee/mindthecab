# Saved static passenger authoring

`prepare-static-figures.py` freezes explicitly pinned Microsoft Rocketbox FBX inputs into posed, simplified scenery. `author-static-passengers.ts` applies those saved figures to selected passenger-card meshes in an existing route candidate. Neither command activates content or changes the runtime. Publication consumes saved output through `route-sibling.ts`.

The reviewed source selection and public download hashes are in [rocketbox-commuters.json](plans/rocketbox-commuters.json), pinned to Microsoft commit `0943055db6ec570bcef9f2c8b41c9e5467c808f9`. Retain the [MIT notice](https://github.com/microsoft/Microsoft-Rocketbox/blob/0943055db6ec570bcef9f2c8b41c9e5467c808f9/LICENSE.md) in the input directory and package. Raw FBX/TGA, decoded PNGs, saved figure data and screenshots remain in ignored private authoring/evidence directories. The input pin document is resolved relative to its saved input directory, so place it beside the downloaded `rocketbox/Assets/...` tree. Do not fetch or regenerate missing inputs during publication.

## Prepare explicit inputs

Use Blender 4.5.10, the version tested by the showcase, and a fresh output for every inspection/preparation:

```sh
blender --background --factory-startup --disable-autoexec --python-exit-code 1 \
  --python tools/remaster/prepare-static-figures.py -- \
  <input-pins.json> <fresh-inventory-directory> --inspect

blender --background --factory-startup --disable-autoexec --python-exit-code 1 \
  --python tools/remaster/prepare-static-figures.py -- \
  <input-pins.json> <fresh-figure-directory> --triangles 2400
```

Every source file is hash/size checked. Inspection records actual meshes, materials, skeletons and bounds; the selected upstream exports contain one mesh at roughly 7–9 thousand triangles. Preparation requires the inspected single-mesh Rocketbox/Bip01 skeleton and explicit body/head/opacity texture matches. Other topology/rig/material layouts fail for review. It lowers the arms using shoulder/elbow/wrist positions, saves two head/arm pose variants, evaluates skinning offline and simplifies each figure to the explicit budget. Output is ordinary indexed position/normal/UV data at normalized height, with decoded PNG texture pins, input/tool hashes, Blender version and inventory. No skeleton or animation is shipped.

The authoritative saved figure JSON/PNGs, rather than repeating FBX processing, are pinned by each route authoring plan. Retain the exact executed preparation source as provenance when maintaining an existing saved study.

Each new layer saves figures/approval/license evidence under a plan-hash subdirectory of `static-passengers/`. It retains the preceding lighting approval role and a distinct `FIGURES-BASE-APPROVAL-<hash>.json` pointer, so extending another station does not overwrite the earlier station's evidence. Existing saved legacy paths remain authoritative and are not migrated during publication.

## Layer and compare

For inspected families with different platform sides, optional `facingByAsset` selects the side for each pinned asset. Composite passenger sheets can use `anchorOverrides` keyed by source asset and node, with explicit foot positions, height and yaw. Each override requires the exact source mesh hash and a recorded review reason. Inspect the original geometry and UVs first: inverted duplicate sheets below the floor must not become extra bodies. Piccadilly's reviewed three-person composite sheet is an example; these anchors are authored offline, never inferred in the player.

```sh
node --import tsx tools/remaster/author-static-passengers.ts \
  <saved-base-candidate> <pinned-plan.json> <fresh-candidate>
```

The plan pins the base manifest, prepared figures, source/notice evidence and selected mesh IDs/material pattern. The recipe expects four source figures/eight poses and vertical 1.3–2.2 m passenger cards. Optional `facingX: 1 | -1` selects the reviewed visible side in local glTF coordinates; the default −1 retains the accepted left-platform output. Explicit +1 is required for the reviewed mirrored Island platforms, whose double-sided source cards otherwise hide an incorrect back-facing orientation. It retains card foot positions and the approach-facing component, varies height/yaw slightly, and balances character selection to avoid identical neighbors. Review a different source orientation/layout before reuse. Every original node name/pose/hierarchy and every unselected mesh is preserved; character geometry is appended in batches. Moving leaves, operating fields, train and sound remain unchanged.

One 2048² RGBA atlas holds body/head/hair regions and a contact-shade tile. Four-pixel gutters and a small repeated overscan preserve source hair UVs slightly outside `[0,1]`; larger excursions fail. Figures use standard glTF unlit materials with authored approximate matte vertex illumination, not a runtime skin-lighting feature. Contact shade is a saved transparent floor surface. The atlas uses the shared Sharp runtime (`REMASTER_SHARP_MODULE` overrides its location).

Optional `lightingAtlasMaxSize` resamples only images referenced by explicit `extras.bakedDiffuse` materials. `savedLightmaps.ts` uses floating-point linear scRGB while filtering, then writes ordinary sRGB PNG. Do not use an 8-bit gamma intermediate: dark radiance channels can collapse into colored bands. UVs, poses and source bake are retained; provenance records both image pins/dimensions and nominal RGBA savings. The 4K source remains saved, and a smaller derivative needs a matched visual check.

Compare the same in-app browser tab/camera and canvas dimensions. Check feet, silhouette/alpha, oblique views, near lettering/floors, motion, cab visibility and runtime errors. Record frame-time outliers as well as p95. Texture dimensions establish a nominal decoded budget, not measured total GPU residency or mobile suitability.

Stage/activate only the reviewed saved candidate. The layer pins its exact parent target manifest, so intervening changes fail. Subsequent publication reuses the same saved candidate; further authoring needs a deliberately rebased layer rather than overriding the parent guard. Keep source-study approval separate from new pending visual acceptance. See [the depth-pass report](../../docs/reports/island-showcase-depth.md) for the actual selected candidate, evidence and limitations.

```sh
npx vitest run tests/static-figures.test.ts tests/remaster-route-sibling.test.ts
npm run typecheck
```
