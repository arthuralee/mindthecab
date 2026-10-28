# Piccadilly station texture pass

27 October 2026. Arthur requested an additional station-artwork pass after the first route-material remaster. This replaces selected dated artwork inside the existing three remastered services; the original services remain. Local visual acceptance is pending, and no production publication was requested.

## Appearance and scope

The pass redraws wall/ceiling atlases at all 20 underground stations from Earl's Court through Bounds Green. Source palettes distinguish the cream/blue ceramic, blue/green/red mosaic, ochre brick and heritage trim families. Station names and roundels use exact code-authored lettering, with generic decorative posters replacing old incidental advertisements. Tile patterns are simplified artistic restorations rather than photographic reconstructions. Shared paving and platform edges also receive clearer material scale, including the original safety-line positions. The outdoor stations receive shared surface treatments where those assets are actually used; their buildings are not rebuilt.

92 explicit source-image mappings produce 81 unique saved images. Wall atlases are 2048×512, nameboards 1024×128, roundels 256×256, paving/side materials 512×512 and platform-edge strips 128×512. The wide wall atlas follows the source's long curved surface instead of stretching a small square bitmap. Source UV envelopes and aperture alpha are retained. The exact opaque source cream infill colour, encoded from RGB 235/235/180, is matched to the new ceiling palette in 20 materials; other material fields and material counts remain.

The saved layer changes 42 mesh resources used by 135 placements in each Arnos service and 103 placements in the Wood Green service. All passenger-stop vicinities in the complete Arnos services have a treated mesh. The separate Wood Green Siding control stop retains its original scenery. Track alignment, station envelope, platform side, existing placements, vertices, normals, indices, operating fields, announcements, cab, train and recordings remain unchanged.

The earlier rail, announcement, crossed-wall-quad, tunnel, retaining-wall, ballast and sky treatments remain. Passengers, vending machines, overhead wayfinding/interchange signs, route maps, specialised end pieces and other untargeted source art remain inherited and can still look dated. The new decorative posters and tile motifs do not claim exact historical advertising or artwork reproduction.

## Saved candidate and tooling

- Current candidate: `reference-content/remaster/candidates/piccadilly-stations-v6/`.
- Saved parent: `reference-content/remaster/candidates/piccadilly-material-v5/`.
- Local build: `bec4ea1347ddba3a1007c9b5`.
- Configuration/authoring: `tools/piccadilly-remaster/{station-plan.json,stationSurfaces.ts,stationUv.ts,stationMaterials.ts,stations.ts}`.
- Alpha-envelope helper: `tools/remaster/textureAlpha.ts`.
- Stage, backup and activation record: `reference-content/piccadilly-remaster/station-publication-v4/`.
- Browser evidence: `reference-content/evidence/piccadilly-stations-iab-v1/`.

Actual PNG and SVG files are authoritative. The optional authoring cache validates the pinned parent, exact source image hash, actual SVG recipe hash and saved output/vector pins. It reuses unchanged raster artwork, then reapplies the exact source aperture mask. This pass uses code-native vector/material authoring; it does not invoke image generation or alter the earlier generated sky. Packaging consumes saved assets only, retains per-variant `STATIONS.json`, `STATION-MAPPINGS.json` and `station-approval.json`, and never promotes approval status.

The saved-sibling publisher now also checks an optional expected target-parent manifest. A changed live remaster requires deliberate rebasing, preventing an older material parent from erasing newer art. Its existing live/staged catalog and manifest guards, operational comparisons, nonvisual byte comparisons and recovery backup remain. The catalog and stable selections are unchanged for this update.

## Verification

- 23 focused tests pass across station paving orientation/vertical-face exclusion, full-envelope alpha preservation, narrow source-paint matching, layered-parent conflicts, sibling publication/operational drift, crossed-quad repair, family retention and existing Piccadilly rail/announcement repairs. Application and strict offline-tool typechecking pass.
- Exact preservation audit checks all 19,026 vertices, normals and indices across the 42 changed meshes: 393 primitives and 6,342 triangles remain. Only recorded UV, image-URI and 20 paint-factor updates differ. All 42 source wall-aperture masks match their complete normalized source envelopes, and the actual delivered files retain four channels. Evidence: `reference-content/piccadilly-remaster/station-preservation.json`.
- An early preview revealed a technical alpha-resize/channel-order problem. It was corrected before local activation, with a regression test covering square-to-wide aperture mapping and invalid channel sizes. Rejected intermediate previews were not activated.
- The ordinary source dependency preflight remains clean for the standard service; unchanged source/missing-resource limitations from the first pass still apply. No new resource omission or substitute operating behavior was introduced.
- The complete staged library verifies 112 launches, 16 owner families, 43 variants and 10,917 pinned files at this snapshot. Source operating data and all three launch overrides remain exact, so the prior full three-service driving replays retain their scope; these are not new full-route visual or listening tests.
- Generic family reaggregation retains saved visual hashes and all explicit station/material approval evidence. Final evidence: `reference-content/piccadilly-remaster/station-final-reaggregation.json`. The reaggregation performs no source conversion or image authoring.
- In-app browser review compares matching Green Park views, then samples Holborn, Covent Garden and Wood Green plus the Holborn-to-tunnel transition in motion. Normal player startup is checked separately. This is representative appearance review, not manual acceptance of every station.

New raster images total 2,994,890 encoded bytes and 169,607,168 decoded base bytes across the complete family; mipmaps and driver overhead are additional. Only the active scenery window is intended to be resident; peak GPU memory was not measured. Geometry, primitive and material counts do not increase. The bounded Green Park browser sample was approximately 119.7 fps / p95 9.2 ms, with 274 draw calls and 1,210 active meshes, before the final matching of the small infill paint factors. It is a desktop sample rather than a controlled performance comparison or whole-route performance guarantee.

The originals and previous saved remaster remain recoverable. User review should judge the sharper station surfaces and simpler new artwork before another artistic expansion or production publication.
