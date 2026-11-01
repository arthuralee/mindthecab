# Source-bound geometry repairs

Crossed four-corner source faces produce overlapping fan triangles, leaving triangular gaps in columns and walls. The shared exporter detects the two strict edge-crossing patterns, verifies distinct coplanar corners and a convex perimeter, and reorders the corners before triangulation. It preserves the first source triangle's facing, all corner positions and UV associations, sidedness, materials and triangle count. Valid convex/concave, noncoplanar and degenerate polygons remain unchanged. This is a source-defect recovery rather than native file interpretation; bulk route/train diagnostics identify it as `CROSSED_QUAD_RECOVERY`.

`src/import/quad.ts` owns the geometry rule. `tools/remaster/crossedQuads.ts` reuses it for saved expanded fan output, updating generated flat normals while keeping authored corner normals and UVs bound to their corners. Historical Piccadilly authoring retains its six-vertex pairing. Source-bound repair also handles pairs after an odd number of triangles, but requires those four corners to match a crossed face in the exact pinned B3D/CSV source. Mirrored source structures may reflect X again. Indexed/shared-vertex geometry and unverified source transforms are not guessed.

## Existing canonical packages

Run from the repository root with Node 22. Inputs are the complete canonical public root and caller-selected source library. The source library root may be a symlink; content-selected path components must remain confined ordinary files. Source bytes are read-only and must match each asset's source SHA. The established native zero-scale-to-one recovery is reused only to identify corners in already recovered saved F objects, with its source lines recorded; it does not modify raw inputs or add a new conversion fallback.

```sh
node --import tsx tools/content/repair-crossed-quads.ts audit <public-root> <source-library> <fresh-report.json>
node --import tsx tools/content/repair-crossed-quads.ts stage <public-root> <source-library> <fresh-work-root>
node --import tsx tools/content/preview.ts <fresh-work-root>/public 4192 --isolated
# After matching-view review and verification:
node --import tsx tools/content/repair-crossed-quads.ts activate <fresh-work-root>
```

Audit writes only its new report. Stage copies changed owners, links unchanged owners, keeps the exact catalog, and verifies the complete library. Geometry gets new content-addressed glTF/buffer URLs; older pinned geometry remains recoverable. Service/train asset identities, placements, operations, textures, material definitions, cab subjects and audio remain intact. Each changed variant links `GEOMETRY-REPAIRS.json` with the source pins, old/new geometry and actual face counts. Existing artwork/approval evidence remains authoritative and is not promoted by this mechanical repair.

For an independent source batch already installed beside unrelated libraries, pass `--owners routes/<family>,trains/<family>,...` to audit or stage (or the explicit array to their exported functions). Every selected owner must exist, and only those owners' source bindings are inspected. Unselected families remain linked and unchanged in the complete verification stage. This avoids treating a separately supplied batch source root as though it contains older installed sources. The exact selection is retained in the report; empty, duplicate, unsafe and unknown selections fail.

Activation checks the catalog, changed owner manifests, staged manifest/file pins and all repaired source hashes again. A concurrent change requires restaging. It swaps only changed owners, keeps backups under `original-public/`, and rolls back an incomplete swap. Hosted/versioned catalogs require normal publication and cannot be repaired in place by this tool. No production upload is implied.

Re-running audit after repair must find no further source-bound corrections. Standard family aggregation preserves the repaired runtime assets and explicit evidence without regenerating materials. Older saved remaster publishers must honor their parent/source guards; deliberately rebase a stale candidate before future art changes instead of overwriting the repaired owner. Future source conversions receive the shared exporter fix directly.

## Verification

```sh
npx vitest run tests/import-quad.test.ts tests/repair-crossed-quads.test.ts tests/remaster-crossed-quads.test.ts tests/import-mesh.test.ts tests/bulk-routes.test.ts tests/bulk-trains.test.ts
npm run typecheck
```

Tests cover both crossing directions, facing, UVs, small/large/rotated planes, exclusion cases, an odd leading triangle, exact agreement between saved repair and fresh conversion (including generated normals), unchanged operations/materials/catalog, source/catalog drift guards, repeatability and preservation through family packaging. Use normal inspector captures at matching distances before/after, with the same cab/HUD settings. Package integrity and representative visual checks do not establish acceptance of every surface or change existing operational limitations.
