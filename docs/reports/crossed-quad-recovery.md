# Recurring column and wall spike recovery

Arthur requested a shared root-cause fix and repair of existing routes on 1 November 2026 after inspecting remastered Tsuen Wan. The actual paused view was near Mong Kok at 818.4 m, although its initial link specified 10 m.

## Cause and conversion fix

Some supplied B3D/CSV faces connect four coplanar corners in a crossing order. For example, a column side lists top/bottom corners alternately instead of following its perimeter. Fan triangulation produces overlapping triangles and a triangular gap, so a rectangular column looks pointed. This is malformed source topology, rather than an incorrect cylinder radius, material effect or runtime deformation. The local OpenBVE reference also uses fan triangulation (`OpenBveApi/Objects/ObjectTypes/StaticObject.cs`, around line 795); the repair intentionally improves these damaged source faces rather than claiming their original order was valid.

`src/import/quad.ts` now detects both strict edge-crossing patterns, requires four distinct coplanar corners and a convex envelope, and preserves the original first triangle's orientation. The shared glTF exporter reorders only those faces, retaining their corner attributes and triangle count. Valid, concave, degenerate and noncoplanar faces remain unchanged. Bulk route/train conversion records `CROSSED_QUAD_RECOVERY`. There are no route-name branches or browser rendering changes.

## Installed saved packages

The source-hash-bound [geometry repair tool](../../tools/content/geometry-repairs.md) repaired 1,806 faces in 296 saved meshes across 18 local owners:

| Packages, including both editions where present | Meshes | Faces |
| --- | ---: | ---: |
| Kwun Tong | 18 | 40 |
| Full Tsuen Wan | 32 | 88 |
| F remaster | 160 | 1,128 |
| Piccadilly | 38 | 446 |
| Nankang | 26 | 52 |
| Tseung Kwan O | 2 | 4 |
| A279 | 8 | 8 |
| R46 remaster | 4 | 8 |
| TKO K-Train | 4 | 16 |
| Tung Chung K-Train | 4 | 16 |

Each Tsuen Wan edition has 44 repaired faces in 16 source meshes. The saved pass matches each candidate's corners to a crossed face in the exact pinned source object, including source mirrors. It reuses the established native zero-scale recovery solely to bind corners in two already recovered F source objects; this found ten additional F faces. Raw source files are unchanged. Generated flat normals follow the corrected triangles; authored normals and UVs keep their corner associations.

New geometry uses content-addressed URLs. Old geometry and approval/artwork evidence remain pinned, and each changed variant links `GEOMETRY-REPAIRS.json`. The catalog/default, asset identities, placements, handling, recordings, announcements and saved texture/material bytes are preserved. Existing art is not regenerated or promoted to approved status. The repair changes the visual topology of both original and remastered local offerings; recoverable prior packages remain available privately.

Activation/backup: `reference-content/crossed-quads-recovery-2026-11-01/stage-v1/{staging.json,activation.json,original-public/}`. Activation moved the changed owners out of that stage: its `public/` is now partial and must not replace the full library. Installed integrity is 145 authored launches, 22 owners, 58 variants and 14,309 pinned files, totalling 1,411,705,150 bytes. No hosting upload or application deployment occurred.

## Verification and limits

Evidence is under `test-results/column-spikes/`:

- Matching before/after inspector views at 818.4, 2,450, 7,010 and 11,010 m; the installed port-5173 views confirm filled columns at 818.4/2,450 m. The corrected view was also opened in the user's normal Chrome profile, reached Ready and reported no console errors.
- Six representative launches and inspector views pass without runtime/audio/resource errors. Tsuen Wan also passes ordinary door closure, acceleration and emergency pressure response. These are bounded checks, not whole-library visual or listening acceptance.
- `preservation.json`: 36 service documents are identical outside asset references; 13,225 prior pins remain exact; all 296 meshes retain material/accessor metadata, index data, and unique position/UV tuples.
- `reaggregation.json`: standard family aggregation retains all 297 repaired buffers byte-for-byte across 20 scoped owners. The unchanged Island/A246 pair is excluded because of the previously documented stable Island approval-path failure. This is a scoped packaging check, not a claim that that older failure is fixed.
- `installed-audit.json`: no further source-bound crossed-quad corrections, with no skipped source parse errors. This rule deliberately excludes unverified/shared-index geometry and other polygon defects.
- Full unit suite: 617 pass; only the pre-existing LT1973 assertion expecting three pairings rather than the six existing pairings fails. Typechecking, focused geometry/publication tests and the committed fixture browser check pass. The pre-existing uncommitted Settings additions in `tests/browser/content-service.mjs` remain untouched.

The development fixture's tool provenance now includes the shared quad policy. Its four JSON metadata documents were rebuilt through the normal fixture builder; every binary asset remained byte-identical (`fixture-update.json`). Future source conversions receive the fix automatically. Family packaging preserves the repaired saved assets/evidence; older remaster candidates still require a guarded rebase before later artwork publication.
