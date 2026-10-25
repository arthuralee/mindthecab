# NYC source asset remaster — first integration batch

This directory owns the isolated asset remaster, separate from the playable importer and main library. The user approved asset work here and explicitly left playable integration to the main thread. The earlier conceptual study remains at `/content/nyc-art-preview/`. This new candidate uses actual source geometry and is at `/content/nyc-source-preview/`.

## Delivered scope

Ten source-bound assets: Stillwell platform, canopy and retaining wall; R46 A-car body, four door-leaf types, truck and wheel. Exports are standard glTF 2.0 with separate original/remastered versions and saved texture dependencies. The canopy's cutout truss planes become three-dimensional members fitted to their original texture quads. Platform surfacing becomes concrete slabs, narrow joints and raised tactile strips. Train geometry and source lettering remain; materials gain separate stainless steel, paint, seat and concrete properties. The plain roof sheet receives a new metal material. The exterior and interior retain low-resolution source photographic detail where no replacement has been reviewed.

This is not a complete F-route remaster, an eight-car train, a cab remaster or a playable service. It is the first batch for visual review and integration. The station viewer assembles representative modules using offsets inspired by the source placement block; it does not claim an imported route alignment. Train display is one A-car; source attachments place the doors, trucks and wheels. Inspector controls exercise both door sides; they are not a native-plugin or operating-system implementation.

The source roof credits **Ipaclansite and BStyles**. R46 source `train.txt` credits programming/sounds to **error46146**, exterior/cab to **Rikabs**, sign animations/performance to **CT1660**, with additional help from **Mr. Railfan**. The package preserves original source hashes and attribution; the artistic additions do not replace source authorship. Train audio is unchanged and not included in this visual package.

## Commands

Explicit authoring, only when intentionally creating a new candidate:

```sh
node --import tsx tools/nyc-remaster/author.ts
```

Packaging the saved output, without authoring/generation:

```sh
node tools/nyc-remaster/build.mjs
node --import tsx tools/nyc-remaster/verify.ts
node --import tsx --test tools/nyc-remaster/source.test.ts
```

Strict scoped type check:

```sh
./node_modules/.bin/tsc --noEmit --strict --skipLibCheck --target ES2022 --module ESNext --moduleResolution Bundler --lib ES2022,DOM tools/nyc-remaster/author.ts tools/nyc-remaster/viewer.ts tools/nyc-remaster/verify.ts
```

The builder copies only its own `nyc-source-preview` directory into public and existing dist. No game bundle, catalog or runtime entry point is edited. Assets, source files and screenshots remain ignored; only authoring/packaging/review tools are committed.

## Saved package and main-thread handoff

Saved root: `reference-content/remaster/candidates/nyc-source-v1/`.

- `manifest.json`: exact file sizes/hashes, source targets, original/remastered glTF resources and triangle counts.
- `approval.json`: prior study approval is distinct from this exported candidate, which awaits visual review.
- `provenance.json`: source paths/hashes, authorship boundaries, limitations and 86 source dependencies.
- `overrides.json`: existing `RemasterOverride` shape; target IDs follow the current importer convention `mesh-` + first 20 hex SHA-256 characters of lowercase library-relative source path. Missing, duplicate or changed targets must fail validation.
- `bindings.json`: the actual 16 door-leaf positions parsed from `Cars/Body/6022.animated`, source expressions, signed 0.8 m travel, 1.5 s opening / 1.8 s closing, truck centers and wheel offsets.
- Each `<id>-remastered.gltf` is self-contained through relative references to saved buffers/textures. All URI references stay within the package, without parent traversal.

The integrator should resolve each target by source path/hash and check the complete dependency lock before publishing replacements. Map each replacementResourceId to its manifest entry; preserve the candidate approval status. Do not treat this asset manifest as an ImportedService. Bind the door leaves through actual simulation state and use the recorded source transform convention. glTF coordinates are right-handed with source X reflected; the Babylon LH loader restores source handedness, so this viewer applies the recorded source-LH attachment positions to its wrapper nodes. Other runtimes must explicitly convert the positions.

The body is the source lights-off `Bodya0.b3d` state. The native animation file and its plugin states are not interpreted generally; the selected static state and door attachments are explicit. Destination lettering is retained from the source and is not claimed to be the active F service display. Cab, route signals, native safety/plugin semantics, wheel rotation, car physics, audio and full-route placement remain main-thread integration work.

## Verification and review

All ten assets export; 126 saved files total about 17.0 MB. The packaged review viewer is about 23.5 MB including its JavaScript bundle. This is an authoring package, not an optimized production payload. Original and remastered models are loaded together for comparison; runtime delivery should load only the selected replacements.

Five focused tests cover CSV object aliases, cube half-extents/transforms, face winding, rejection of unsupported commands and truss preconditions. Package verification checks source hashes, every saved resource hash, glTF transitive references, index/buffer bounds and finite vertex data, retained train triangle counts, 16 door attachments, stale/missing/duplicate target rejection and public/dist delivery hashes.

The canopy module grows from 372 to 4,476 triangles; the platform from 10 to 10,112 (mostly tactile studs). Body geometry remains 3,372 triangles; each door leaf remains 16. Geometry is grouped by material before export to limit draw calls. Visual review covers both variants at matching station/exterior/interior viewpoints and door opening/closing. Captures and review status are saved under ignored `reference-content/evidence/nyc-source-v1/` and the candidate `review.json`.

Known limits: no surveyed structural claim; source photographs have baked shading and low-resolution labels; the analytic reflection environment is a preview approximation; the floor panel and steel roughness are artistic choices. The new source-bound result is a candidate awaiting user review even though its earlier concept/material direction was approved.
