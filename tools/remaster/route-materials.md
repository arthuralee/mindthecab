# Source-bound route material authoring

This is explicit offline authoring of selected saved PNGs, not a runtime appearance mode or an arbitrary-route automatic remaster. Inspect actual source driving views and used-material coverage, then author a plan with exact source owner/image hashes, recipes, palettes, dimensions, source dependency evidence, descriptions and limitations.

```sh
node --import tsx tools/remaster/author-route-materials.ts <public-root> <pinned-plan.json> <fresh-candidate> [verified-texture-cache]
node --import tsx tools/remaster/route-sibling.ts stage <saved-candidate> <fresh-work> [public-root]
node --import tsx tools/content/preview.ts <work>/public 0 --isolated
node --import tsx tools/remaster/route-sibling.ts activate <work>
```

The recipes author restrained concrete, granular track bed, ribbed sheet, ceramic mosaic and perforated sheet. They are code-authored materials, not recovered scans. Plans own exact content choices; source filenames are not interpreted by the player. Keep signs, instruments and other identity-bearing artwork as exact source assets unless separately authored/reviewed. Each recipe retains the entire normalized alpha envelope; optional source borders/dark-pixel masks apply only to explicitly reviewed material sheets. Source geometry buffers, UVs and placements remain unchanged.

The saved candidate contains a self-contained family, all source dependencies, per-variant `REMASTER.md`, `MATERIALS.json`, `DEPENDENCY-PREFLIGHT.json`, pending approval evidence, actual output dimensions/hashes and source coverage. The source preflight must cover the selected variants and have no unresolved relocation/reconversion blocker. A source or output change stops packaging; publication consumes saved files and never invokes this authoring command.

The optional saved-candidate texture cache keys actual source-image SHA-256 plus appearance parameters and recipe version, independently of owner URLs or descriptive text. Identical input/recipe pixels can be reused across families while each family receives its own bytes. Conflicting cached output hashes, changed saved bytes or a different recipe version fail. Different recipes author fresh outputs. Saved reviewed bytes remain authoritative, including when a later source-media rebase reuses them.

Current authoring plans and authoritative candidates:

| Scope | Plan | Saved candidate |
| --- | --- | --- |
| Kwun Tong | `content/remaster-material-plans/kwun-tong-v2.json` | `reference-content/remaster/candidates/kwun-tong-material-v3/` |
| Full Tsuen Wan | `content/remaster-material-plans/tsuen-wan-v2.json` | `reference-content/remaster/candidates/tsuen-wan-material-v2/` |
| All six Tseung Kwan O services | `content/remaster-material-plans/tseung-kwan-o-v2.json` | `reference-content/remaster/candidates/tseung-kwan-o-material-v2/` |
| Nankang | `content/remaster-material-plans/route-1125d40684657d16-v1.json` | `reference-content/remaster/candidates/nankang-material-v1/` |

Earlier plans/candidates retain the original source snapshots and sample evidence. Their guards must not be weakened after a media or artwork update. Activation is scoped, rechecks live/catalog/target hashes and keeps a private backup. An activated stage is partial because its owner moved into the live library; do not serve it as a complete preview.

Use `CAPTURE_CAB=0 CAPTURE_HUD=0` with `tools/ui/capture-route.mjs` for matching unobstructed scenery. `CAPTURE_PROFILE=1` runs the existing ten-second inspector profile at each position, requires a visible browser and rejects backgrounded samples. Static profiles separate draw/active-mesh/loading work; they do not measure GPU execution, throttled startup or driving/audio performance. Stop the preview after review. See [the report](../../docs/reports/remaining-library-remasters.md) and [browser guide](../../tests/browser/README.md).

Checks: `npx vitest run tests/remaster-material-author.test.ts tests/remaster-route-sibling.test.ts tests/remaster-texture-alpha.test.ts`, plus the actual selected-family runtime/visual review.
