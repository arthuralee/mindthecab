# Static geometry delivery

`geometry-delivery.ts` batches compatible opaque/masked triangle primitives inside each existing glTF mesh. It preserves indexed vertex attribute bytes, triangle winding, material assignments and all node transforms/names. It never merges across nodes, changes route placements, edits train/cab/audio/operations, or adds runtime branches. Transparent/additive/glow primitives retain separate sorting/attenuation. Animated, skinned, morph, sparse, compressed and unknown accessor-extension documents are kept unchanged rather than approximated.

Build a separate complete public root from pinned master packages; the destination's parent must exist:

The normal combined build is `npm run build:delivery -- <source-public-root> <new-delivery-root> <audio-cache>`. It first delivers reviewed native FLAC, then applies the offline owner selection in `content/geometry-delivery.json`. All 12 retained F variants are selected through their owner; this policy is unrelated to camera position or the area used for benchmarking. The hosted publisher uses the same pipeline automatically after reconciliation/retirement pruning. It does not modify master packages or any upload already in progress.

For a geometry-only pass on an existing saved tree (including a reviewed FLAC tree):

```sh
node --import tsx tools/content/geometry-delivery.ts <source-public-root> <new-delivery-root> /content/routes/<family>/manifest.json
```

Repeat the manifest URL to select more route families. `--copy-only` saves a byte-exact baseline instead of optimizing. The command rejects existing/in-place destinations, unsafe paths, symlink dependencies, changed pins and concurrently changed inputs. All other installed owners and the catalog are copied verbatim. It never activates packages or publishes to hosting.

Each changed glTF gets a new compact hash-named binary and glTF. Dependent runtime JSON resource hashes/sizes are updated recursively, including hash-named JSON resources. Referenced original assets required by exact review evidence are retained; otherwise obsolete geometry buffers are removed. Materials, scene/node definitions, IDs, source paths/hashes and prior review records remain intact. `GEOMETRY-DELIVERY.json` pins the input manifest, source/output assets and per-asset primitive counts; each variant references it so ordinary owner pruning retains the optimization record. The package build ID and file pins cover the resulting closure. Source masters are never modified. Rebuilding from identical inputs is deterministic; applying the pass again is byte-exact for already batched owners.

The optimizer independently compares the indexed position/normal/UV/color byte stream per mesh/material before and after batching. This verifies triangle order within each material, winding and every vertex attribute; it does not replace a visual check. Grouped primitives have larger bounding volumes, so more triangles may pass frustum culling even while mesh count and draw calls fall.

For a matched browser test, serve separately saved baseline and delivery roots with `tools/content/preview.ts <root> <free-port> --isolated`. Use the same in-app browser tab, service, camera chainage, cab/HUD and canvas dimensions. Wait for Ready, then collect repeated foreground **Measure performance** samples in the internal route inspector. Avoid concurrent builds during samples. Inspect matching images and motion as described in [browser review](../../tests/browser/README.md); static samples exclude simulation and audio. Stop the preview servers afterward.

For a later authorized upload, use the normal scoped hosting publisher. It applies FLAC followed by configured geometry automatically; an explicitly selected saved combined root with `--public-root <delivery-root>` is also idempotent. Dry-run output reports both transformations. Exact geometry and audio evidence survive subsequent family pruning. An optimized preview is not a production deployment. Future source/remaster changes receive a fresh pinned delivery build; do not overwrite canonical masters with encoded output or reuse a stale stage.

Verification:

```sh
npm exec vitest run tests/geometry-batching.test.ts
npm run typecheck
```
