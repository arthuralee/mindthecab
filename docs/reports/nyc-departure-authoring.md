# NYC departure scenery candidate authoring

The saved candidate at `reference-content/remaster/candidates/nyc-departure-v1` adds source-bound scenery detail visible from the actual 1145 m departure cab through the West 8th approach. Approval remains **awaiting user visual review**. The approved R46 source cab, all operating and audio data, signal state bindings and original placement transforms remain unchanged.

The authoring tools live in `tools/nyc-departure/`; ordinary package builds consume saved files and never invoke creative export. The candidate carries 27 departure targets scoped to 223 exact placement IDs (25 scenery targets plus two 1155 m signal states), plus the three unchanged saved Stillwell targets. Anchors at 1125 m are included because their 25 m modules overlap the 1145 m start. No source anchor beyond 1725 m is selected.

## Authored changes

- Rail heads, webs, feet, base plates and fasteners follow the original rail top quads, including precurved source track. Original gauge, running elevation, placement and curve alignment remain authoritative.
- F Train Tower wide/angled facades and D Train Tower front use saved generated restorations of their original source photos. Original normalized UVs remain intact. Dimensional frames, mullions and sills add depth without covering the photographic panes, blinds or cream door. Flat opaque glass used in the first candidate was removed after root review.
- Roof surfaces use restrained dark paint. Source green steel panels receive folded edge angles and bolt heads, fitted to their original edges. This includes the upper flyover families above West 8th, not just the departure track.
- Saved reviewed concrete maps replace slab, retaining wall and main platform concrete imagery. Main concrete albedo is reduced to .48/.47/.44 with metallic factor zero; weathered steel is classified separately. No global light or exposure change is made.
- Source factual signs, station lettering and other facade imagery remain unchanged. The two 1155 m double-signal states receive opaque append-only housings; original lens/glow geometry, materials and live state bindings are retained as exact glTF prefixes. Other signals remain original.

Saved generated image provenance, prompts, dimensions and SHA-256 values are recorded in `docs/reports/nyc-departure-material-provenance.md` and `provenance.json`. The narrow facade generator returned a different raster aspect ratio from the source; original geometry and normalized UV positions are retained, and the candidate needs actual cab review for the resulting proportions. This is a visual interpretation, not a surveyed reconstruction.

## Verification and cost

Six focused authoring tests pass: four geometry checks cover source rail top/gauge/length preservation, rejection of upright rail side planes, unsupported face rejection and finite source-fitted facade details; two signal-state checks verify exact source prefixes and opaque added housing materials. Strict TypeScript checking passes for all departure authoring/verification tools and tests.

The saved glTF verifier passes for 30 entries and 184 locked files totaling 34,363,840 bytes. It checks hashes, transitive local resource safety, finite vertex attributes and triangle winding. Across both original and remastered resources it examines 105,874 triangles. The imported 117L mesh retains 140 original triangle-normal disagreements in both variants; 372 degenerate triangles occur across the retained source variants. No new winding disagreements are introduced.

The 27 departure replacements contain 812,776 triangles when all 223 scoped placements are instantiated, compared with 134,656 triangles for their originals. These are total scoped counts, not simultaneous camera visibility or GPU memory measurements. The runtime agent owns measured frame time, live cab and motion review; see the integration report and `reference-content/evidence/nyc-departure/` for the latest results. The initial preview was reviewed at 1145 and 1250 m, leading to the restored-facade correction above. Final snapshot runtime review remains separate from authoring integrity verification.

## Closeout verification, 25 October 2026

These counts describe the saved candidate inspected during closeout, including the later append-only signal housing revision. The source package is now archived at `reference-content/staging/public/content/library/nyc-f-r46/`. The six focused tests, five packaging tests, strict authoring/packaging TypeScript check and read-only saved candidate verifier pass without creative export or publication. Runtime captures of earlier builds remain historical evidence and do not establish visual acceptance of this 30-entry candidate. No saved art, geometry, live family content or preview was regenerated for closeout.
