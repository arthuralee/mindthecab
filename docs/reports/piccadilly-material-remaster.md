# Piccadilly Line material and station-wall remaster

27 October 2026. First content-only pass, locally registered alongside the originals. User visual acceptance is pending; no production upload was requested or performed.

## Result and coverage

All three playable source variants have sibling `-remastered` identities in family `piccadilly-line-remastered`, paired with the existing accepted `train-lt1973-remastered`. Their launch IDs append `-route-remastered` to the corresponding existing launches. The library uses its existing remaster decoration and variant selector.

| Service | Stops | Treated placements / original total |
| --- | ---: | ---: |
| Barons Ct to Arnos Peak | 22 | 9,482 / 14,815 |
| Barons Ct to Arnos | 22 | 9,482 / 14,788 |
| Barons Ct to Wood Green | 21 | 10,748 / 14,582 |

The complete original continuation is retained. Six explicit source-image mappings resolve to four unique new images: restrained cast-iron tunnel lining, metre-scaled weathered retaining brick, irregular track ballast and a generated London suburban sky. Tunnel/black background events are preserved. The sky is an atmospheric approximation, not a surveyed panorama. Station names, distinctive artwork, operational signs, signals, passengers and unrelated textures retain their source art.

The in-app review also exposed missing triangular station-wall patches. The supplied station objects use crossed four-corner faces, including `Addface2,6,7,8,9` on cylinder-generated alternating end vertices in `Green Park.csv`. Saved mesh repair reorders 416 coplanar, self-intersecting quads across 26 station meshes. It preserves the same four corners and UV-to-corner association, with no added triangles or shifted station envelope. The normal cab camera confirms the Green Park holes are filled. Valid, concave, degenerate, noncoplanar and shared-index geometry is excluded from this narrow repair.

Every placement pose, operational track block, station, timetable, signal binding, marker, brightness event and recording remains unchanged. Knightsbridge announcement and prior rail recoveries are retained. Original source dependency preflight found no recoverable relocation; Wood Green's `Object/lusigs/tb/shunt_tun.csv` remains genuinely absent without a package-scoped candidate under its inherited limitation. No new resource omission or core support substitution was introduced.

## Saved inputs and publication

- Authoring configuration/tool: `tools/piccadilly-remaster/{material-plan.json,author.ts}`; see its README.
- Authoritative candidate: `reference-content/remaster/candidates/piccadilly-material-v5/`.
- Built-in ImageGen output/prompt: `reference-content/remaster/candidates/piccadilly-sky-v1/{london-sky.png,generation.json}`. Generation requested a natural 2:1 diffuse London sky with a low ordinary suburban horizon, similar edge brightness, no landmarks, foreground railway, text or watermark. Exact prompt, raw image hash, actual delivery dimensions, tool hashes and source/output mappings are saved in candidate provenance.
- Source family manifest SHA-256: `156bd4464fe94db3c5b6593abf7a1c600470ad4ae43e86cb3ae8743bf5effbc2`.
- Local remastered build: `2f69c4bea597d677751f21df`.
- Publication/evidence/backup: `reference-content/piccadilly-remaster/local-publication-v1/`.

`tools/remaster/route-sibling.ts` packages saved outputs without importing or regenerating art. It checks source/candidate pins, all operating fields, poses, dependencies and nonvisual bytes, and verifies the complete staged library. Activation checks live/staged catalog and manifest hashes again, keeps the prior catalog and target recoverable, and changes only the new sibling owner and catalog. The originals, train owners, existing launches and default remain. The activated stage is partial; do not serve/copy it as a complete library.

Each sibling variant pins `REMASTER.md`, `MATERIALS.json`, `approval.json` and original import/recovery evidence. Approval stays `awaiting-runtime-and-user-review`; successful runtime checks below are separate from user acceptance. No acceptance of the accepted train cab is transferred to the new route artwork.

## Verification and costs

- Eight focused tests pass: crossed-quad geometry/UV preservation and exclusions; saved sibling publication, hash conflicts, concurrent catalog changes and validly pinned operational drift; retained Piccadilly rail/announcement recoveries. Eleven family/service regression tests also pass.
- Application typechecking and focused strict offline-tool typechecking pass. No `src/` edits belong to this pass. Concurrent unrelated application/audio/fixture work was preserved.
- Complete staged/local library verification: 112 launches, 16 owner families, 43 variants, 10,760 pinned files. These are the measured publication snapshot, not future fixed expectations.
- Independent source-stop/extent checks and full fixed-step normal-control replays pass for all three composed services: 199,737 / 202,736 / 187,959 ticks, respectively, ending stationary with all 22 / 22 / 21 stops completed in order. Evidence: `reference-content/piccadilly-remaster/driving.json`.
- Generic family reaggregation preserves all 596 saved image/buffer hashes and material/approval evidence. The scoped rebuilt library verifies six launches, three owners and seven variants. Evidence: `reference-content/piccadilly-remaster/reaggregation.json`. No source reconversion or image generation was used in this retention check.
- The 108 treated meshes retain 1,019 primitives and 12,030 triangles. Replacement textures total 4,456,448 decoded base bytes across four unique outputs; mipmaps/driver overhead are additional. Pinned sibling content is 38,015,609 bytes versus 60,421,514 in the original owner; this is closure deduplication/retention scope, not a codec benchmark. Detailed costs: `reference-content/piccadilly-remaster/costs.json`.
- In-app browser review used the normal cab camera at Baron's Court, Green Park, Holborn, Wood Green and a tunnel at 76,000 m, plus moving scenery from Baron's Court through the tunnel beyond Earl's Court. The ordinary library selector/Play flow successfully starts the standard remaster. Saved screenshots and UI evidence: `reference-content/evidence/piccadilly-remaster-iab-v1/`. Earlier Chrome source captures remain under `piccadilly-remaster-before-v2/` and `piccadilly-remaster-stations-before/`.
- A bounded in-app tunnel measurement at 1024×768 retained 258 draw calls and 1,275 active meshes in each arm. The source sample reported p95 15.1 ms; the earlier candidate with identical tunnel geometry/materials reported p95 9.1 ms. Desktop load was uncontrolled and only one sample per arm was taken, so this is no claim of a performance improvement. The final sky/ballast changes do not change this tunnel geometry. Measures are separate from audio review.

An initial preview origin hit stale Vite shader-module fetches; restarting the dedicated preview and using a fresh localhost origin resolved it. This was a development-server cache issue, not a candidate asset change. Preview servers started for this pass were stopped.

## Review limits

This pass repairs high-salience defects and broad materials. It does not redraw every station tile, advertisement or passenger, and inherited bright/low-resolution station artwork remains conspicuous in some places. Acoustic content was preserved byte for byte; no new listening acceptance is claimed. The fixed-step driving check establishes operation, while the bounded in-app pass samples appearance and motion. Further artistic expansion should follow user feedback on this playable first pass.
