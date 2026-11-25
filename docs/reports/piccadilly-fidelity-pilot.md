# Piccadilly fidelity pilot — 24 November 2026

Arthur requested the accepted Island Line/F principles for London Underground. A separate local **Piccadilly Line · Lighting pilot** now contains the complete Baron's Court–Arnos Grove peak service, with a representative Knightsbridge station treatment and shared tunnel/rail/passenger improvements. The main Piccadilly family and its three variants remain unchanged. New artwork awaits user visual acceptance; no production publication or application/runtime change is part of this work.

## Saved result and scope

Source: `piccadilly-line-remastered`, manifest `a0673657b441851b4dc0a8274159fbdfe972f2fe533604adec061cad2e42d326`, variant `route-271185886551b137-remastered`. This is the current station-artwork **and PCC announcement** owner, rather than a historical visual-only candidate. The accepted 1973 Stock train is reused unchanged.

Result: `reference-content/remaster/candidates/piccadilly-fidelity-figures-v4`, manifest `e3fb04c8a6de64bd3dad1b37cf6fc6b633f6fe081a2ecda2d7945956b276edb3`, family `piccadilly-line-fidelity-pilot`, variant `route-271185886551b137-remastered-fidelity-pilot`. Launch: `bulk-route-271185886551b137-train-lt1973-route-remastered-fidelity-pilot`.

Knightsbridge's four 25 m source platform modules receive source-fitted dimensional fluorescent fittings, saved diffuse bounce lighting, wall/ceiling wash, roughness variation and one local saved reflection cube. Offline emitters illuminate both walls and the whole platform, avoiding a bright doorway against an unlit station. One 3072² runtime lighting map uses 36 MiB decoded RGBA before mipmaps. The 256px prefiltered cube requires no live capture. Source namebands, roundels, colours, layout and generic advertisements remain.

Two shared tunnel half-sections receive lining ribs and cable conduits, and 40 explicitly pinned rail assets receive dimensional heads/webs/feet. These changes follow the supplied cross-sections and existing rail surfaces. Three shared passenger-card assets become static posed 3D figures at the original foot anchors, using eight saved poses/four Microsoft Rocketbox adults with the retained MIT notice. The shared 2048² atlas uses 16 MiB decoded RGBA before mipmaps; the five/ten/fifteen-body assets contain 11,999/23,998/35,996 triangles. These assets affect referencing platforms throughout the selected service, with other passenger assets inherited.

Supported route data supplies restrained ACES/bloom/AO, one shadowless train-front spotlight and a route-local 60% cab-brightness floor. Daylight ranges derive from the source brightness events; the exterior panorama and 1200 m far clip remain visible. There is no live station-light pool. Other stations retain the earlier artwork remaster; this is not yet bespoke baked lighting for all 22 stops or the other two service variants. People remain static and some inherited signs/props remain visibly coarse.

## Shading repair and reusable tooling

Introducing lighting exposed alternating reversed vertex normals on the legacy curved station surfaces: 48 of the 96 inspected wall/vault corners pointed the wrong way. Original positions and triangle winding were usable. The initial bake produced dark triangular bands and was rejected. The offline `meshNormals.ts` helper now rebuilds reviewed geometric normals, or inward radial normals for explicitly inspected circular surfaces. This repairs lighting without moving source vertices or changing their UV/index associations. It is not an indiscriminate importer policy; the reviewed cross-section is required. The source of the legacy normal defect has not been attributed to the BVE author versus an earlier conversion.

Tunnel rib profiles also require ordering along each half-section; angular sorting wraps across the negative-X half and can produce diagonal spikes. The author orders by height for these inspected profiles and rejects discontinuous edges. These are offline authoring repairs, with no route-specific runtime conditions.

`savedRouteCandidate.ts` clones a pinned current variant into a self-contained sibling and keeps current recordings/dependencies. `inheritedEvidence.ts` preserves exact archival JSON bytes inside provenance, so historic owner URLs do not escape into runtime dependency validation. Existing material-author callers retain the same helper export. Shared static-passenger notes now identify the actual train generically and link the correct plan-specific license directory.

Commands and source guards are in the [Piccadilly tooling guide](../../tools/piccadilly-remaster/README.md). The saved outputs are authoritative. Private authoring study: `reference-content/remaster/studies/piccadilly-fidelity-2026-11-24/`; selected raw bake `work-v6/` (Blender 4.5.10 LTS, Metal, 64 samples, 3072px joined atlas, 100% coverage), selected lighting candidate `piccadilly-fidelity-lighting-v4`. Earlier failed/striped bakes are retained as rejected studies. Final tool snapshots are in `tool-snapshots/final/`. No one-off launcher is required.

## Verification and cost

Twenty-nine focused tests pass across saved-route cloning, shading normals, sibling staging, existing material-author evidence, static figures and Piccadilly rail recovery. Application typechecking and explicit offline-tool typechecking pass. Canonical staging/activation verifies 236 launches, 40 owners, 122 variants and 39,818 pins. `preservation-v4.json` checks all 46 selected assets' original geometry buffers/accessors/views and source node poses, exact placements and all 76 nonvisual assets. Staging separately checks route/scenario/operating fields and source identities. All earlier catalog entries and the default launch are exact; only one sibling route/launch was added.

In-app browser foreground samples at chainage 72,535 m, cab/HUD off, **1280×720 canvas**, same desktop:

| Metric | Existing artwork remaster | Fidelity pilot |
| --- | ---: | ---: |
| FPS | 60.00 | 60.00 |
| 95th percentile frame interval | 17.4 ms | 18.4 ms |
| Maximum frame interval | 17.8 ms | 28.8 ms |
| Mean synchronous render work | 3.50 ms | 5.42 ms |
| Draw calls | 139 | 136 |
| Active indices | 12,210 | 306,270 |

The 60 Hz presentation cap hides available headroom, and the added geometry/render work is a real cost despite similar FPS. A separate 25 m/s scanner traversal from 72,450 through the station sampled 57.7 FPS, p95 21 ms and maximum 68 ms, including six streamed imports averaging 53.9 ms. It continued to 72,846 m with scenery ready. These are bounded local desktop checks, not GPU timing, mobile performance, network startup benchmarks or full timetable/listening acceptance. Earlier native-size samples are retained separately and are not used for the matched table.

Before/after, rejected-striping, repaired-lighting, tunnel, daylight, moving and normal-player evidence is retained under `test-results/piccadilly-fidelity-2026-11-24/`. No source media, generated mesh/image outputs or screenshots belong in Git.

Normal local library selection → Play → Stations → Knightsbridge completes with scenery ready and the current PCC announcement cues playing. Ordinary doors/coast/P2 controls depart into the tunnel; the moving snapshot reaches 72,604.81 m at 2.96 m/s. Emergency braking subsequently stops at 72,666.48 m with 414.8 kPa cylinder pressure and advancing simulation ticks. Both snapshots have empty runtime/audio errors and no scenery-delivery failures. Cab visibility and the train-front beam remain coherent through the station-to-tunnel transition. This is a bounded operation check, not a complete service replay.

## Local publication and review

The guarded sibling activation used `stage-v4/`. Local catalog SHA: `2ba0f579e5a713150dbbeeac66ef31e8539656aa3cdfe96f0fd606c367efa718`. Recovery is limited to `stage-v4/original-public/content/`; it is not a complete old library. The stage is partial after activation because its owner moved into `public/`. Future publication must consume saved output, retain newer catalog entries and compare current source/target/catalog guards. The original and current main route remain intact.

The remaster skill requires: “Review a small representative change in motion and at a stop before expanding”. Knightsbridge is that review slice; expand to other station shapes and services after the direction is accepted. Saved approval files remain `awaiting-user-visual-review`.

## Wayfinding and end-wall follow-up

Arthur reviewed the pilot positively and requested clearer way-out signs and a less yellow platform-end wall, pointing to the current browser view at 72,581.7 m. The follow-up is saved as `piccadilly-fidelity-wayfinding-v3`, manifest `ba4d4f34f9db73a967a8cb2c087ad5128b4d143412602fb098ea022c65c1724f`, layered over the exact figures-v4 parent. The old candidate remains a recovery input. The new artwork remains pending user review.

Two 128px inherited sign atlases become 1024px vector-authored signs with clear right arrows and restrained yellow-on-black lettering. The special sign retains its exit-point badge and Brompton Road/Knightsbridge destinations. TfL's [Underground Signs manual](https://foi.tfl.gov.uk/FOI-0092-2526/lu-signs-manual.pdf), printed pages 26, 29 and 110, guides arrow placement, contrast and supporting destination hierarchy. Gill Sans is a local visual approximation rather than New Johnston; the saved rendered PNGs and adjacent SVGs are authoritative.

Three images replace vivid yellow brickwork, coarse portal outlines and the brown cabinet with quieter ivory ceramic finishes, subtle grout and a grey-green cabinet. The original source's warm material multipliers are neutralized as well as the images. The portal's complete normalized alpha aperture is retained, including inherited edge discretization; there is no change to tunnel clearance or station geometry. These are authored appearances, not a measured reconstruction of the station.

The explicit source plan identifies three shared assets within this pilot: the ordinary way-out sign has 14 placements, the destination sign one, and the end wall four (Knightsbridge, Manor House, Turnpike Lane and Bounds Green). No main-family asset is overwritten. All 746 other service assets, original buffers/accessors/indices/UVs/nodes/placement poses, operating documents, lighting maps/cube, figures, cab and recordings are exact. Mechanical preservation additionally checks all 1,048,576 output portal alpha samples against their mapped source samples and retains all prior assets/evidence byte for byte. No new geometry, draw calls, lights or live reflection work is introduced. Five new images total 379,034 bytes compressed and 16 MiB RGBA before mipmaps; package storage also retains the prior imagery for recovery.

Fourteen focused alpha-envelope, sibling-publication and station-material tests pass, as does explicit offline-tool typechecking. Canonical staging checks 236 launches, 40 owners, 122 variants and 39,828 pinned files. The saved author requires exact parent/mesh/image bindings and a fresh output; staging/activation additionally guard the current source, target and catalog. Local catalog bytes remain unchanged. Private study: `reference-content/remaster/studies/piccadilly-wayfinding-2026-11-24/`; browser evidence: `test-results/piccadilly-wayfinding-2026-11-24/`. No runtime or production changes.

At 72,535 m, matched 1310×983 foreground samples with one 3D scene active: before 60.00 FPS/p95 17.4 ms/mean render 4.00 ms; after 60.00 FPS/p95 17.5 ms/mean render 4.30 ms. Both have 136 draw calls, 469 active meshes and 306,270 active indices. An earlier 52 FPS candidate sample had the source 3D scene also loaded in a second in-app tab; it is retained as `after-performance.json` and excluded from this comparison. The isolated result is `after-performance-isolated.json`. This does not establish mobile GPU/memory cost or performance beyond the desktop presentation cap.

In-app review checks close lettering at 72,565 m, the end wall at 72,581.7 m, a 25 m/s traversal to 73,027 m and the shared end wall at Manor House/82,981.7 m. The guarded local activation uses `stage-v3/`, with scoped recovery at `stage-v3/original-public/content/`; this stage is partial after activation. Normal library → Play → Stations → Knightsbridge reaches completed scenery with empty runtime/audio errors and no delivery failures. The installed review tab is restored at 72,565 m. The private preview/cache is stopped and the temporary viewport override reset; the normal 5173 server remains running. New artwork is local only and awaits review.
