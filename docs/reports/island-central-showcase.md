# Central station fidelity checkpoint

On 8 November 2026 Arthur accepted the showcase's appearance and requested Central next, with a review gate before extending the rest of the line. This updates only Central's two station chunks in the existing Lighting showcase. The accepted route, Sheung Wan treatment, A246 and full continuation are retained. New Central visual acceptance remains pending. No production publication or app deployment is performed.

## Authored treatment

Central retains its red identity, bilingual station names, source platform envelope, track alignment, screen doors, signs and characteristic grey tiled platform. Saved vector surfaces replace five low-resolution wall/floor image envelopes; source directional artwork and display signs outside that selection remain. Existing saved fictional photographic posters, door artwork and the licensed commuter atlas are reused. New satin lightbox rims, ceiling panels, steady luminous door-header diffusers and glass fitted to the original moving leaves add depth.

Fifty-six source passenger cards become posed static 3D commuters at the same foot anchors: 32 in the 1200 m chunk and 24 in the 1350 m chunk, totaling 134,386 figure triangles. These use the same eight prepared poses/four MIT-licensed Microsoft Rocketbox adults and 2048² atlas as Sheung Wan. There is no runtime skeleton or passenger animation; figure illumination/contact shade remains an authored approximation.

Blender 4.5.10 LTS Cycles bakes 256 samples/eight maximum bounces into two 4096² diffuse-lighting atlases. Eight and ten selected static nodes respectively pass independent white-emission coverage checks at **100%**. The source 4K EXRs/raw pixels, HDR probe faces, configuration, coverage masks, reference and `.blend` remain saved. Runtime maps are filtered to 3072² in floating-point linear light; together they occupy **72 MiB RGBA before mipmaps**. The shared crowd atlas adds no new distinct atlas pixels over the preceding showcase. Other new artwork is additional memory; these dimensions are not measured total GPU residency.

The first bake exposed inherited untextured structural colours at roughly 2% linear reflectance. That version remained too dark and was not installed. The selected pass gives matching nonblack concrete a roughly 22% finish and adds offline directional wall-wash emitters. Zero-black plinths and adjacent tunnel materials retain their source treatment. All 160 area emitters exist only in the offline study; no traveling fixture pool is added to the game. Header lamps emit steadily through saved material data.

This is an authored physical-material adjustment for the selected bake, not a blanket change to source colour conversion. Legacy display colours should not automatically become the albedo assumptions for every new lighting study.

Central's saved reflection cube covers 1200–1450 m with 25 m edge fades. Sheung Wan's existing 200–490 m cube/range stays exact. Arthur separately authorized [generic reflection-section support](route-reflection-sections.md); the renderer selects one saved cube, releases distant ones and contributes zero reflection outside the authored sections. Source cab brightness, fog, ACES/bloom/AO and other station lighting remain exact; Central's scenery ambient becomes 0.16 with its inherited moving point-light contribution disabled because transport is baked.

## Saved output and guards

Base: `reference-content/remaster/candidates/island-showcase-steady-lighting-v1/`, manifest SHA `626660a3e099a25a535d59d3078a0441d0c8feafa141addb1dfc75e0cb74a869`. Selected candidate: `reference-content/remaster/candidates/island-central-showcase-v3/`, manifest SHA **`c645858ede95c2d1bbdb66bab50a108d467cfbe596bc1c3ec8b91d83963e6971`**. The master owner contains 318 pinned files / 134,735,002 bytes, including retained inputs/intermediates/evidence. This is not a cold-start transfer measurement.

The [pinned Central plan](../../tools/remaster/plans/central-lighting.json), [figure plan](../../tools/remaster/plans/central-static-passengers.json) and [station tooling](../../tools/remaster/station-lighting.md) separate preparation, bake, saved assembly, audit and publication. Study: `reference-content/remaster/studies/island-central-2026-11-08/`; selected bake: `work-v2/`. Exact preparation/assembly source snapshots and authoring plans are retained beside it. Earlier dark candidates and `work-v1/` are private rejected studies, not publication inputs.

The station audit verifies **51 of 53 mesh assets unchanged**, 287 prior non-replaced files/evidence pins exact, original geometry storage/accessors and node poses/hierarchy preserved in both edited chunks, and all 60 source moving-leaf mesh identities retained. Only explicit static bake/passenger nodes are remapped; glass follows the existing leaf node. Service fields apart from assets/scenery, including the cab curve, stops, signals, scenario, doors and recordings, are exact. The previous reflection section and every unrelated scenery field are exact.

Extending the figure tool initially reused an old evidence path. It now writes each new layer into a plan-hash directory and retains earlier approval pointers, preventing a later station from overwriting earlier station evidence. The preservation audit enforces that retained-file boundary. The old saved source remains authoritative.

Guarded local activation: `stage-v3/` under the study. Its `original-public/content/` is a partial recovery tree containing the preceding showcase and exact catalog, not a playable library. Canonical checks pass with 235 launches, 41 owners, 123 variants and 39,257 files. Catalog SHA remains `03b3183d117d38b1fd89340f5f3ca2394c53349a3b7b240ca28e28a2d2b98da0`; the independent pilot source remains `5d8c4ecbbae7f5ade62573f69e528720991932227e9135094d637213880c6c4b`.

## Visual and performance review

Private evidence: `test-results/island-central-2026-11-08/`. Matching before/after camera: 1295 m, 1280×720, cab/HUD off. The 1360 m view exposes the red wall/lettering more clearly; the 1295 m source layout looks through a platform opening. A bounded scanner pass from 1175 to 1494.2 m checks both transitions and steady illumination, with Ready scenery and no observed holes/spikes in the inspected captures. This is a high-speed visual streaming check, distinct from normal driving.

| Version at 1295 m | FPS | p95 | Maximum | Draw calls | Active indices |
| --- | ---: | ---: | ---: | ---: | ---: |
| Preceding Central scenery | 120.00 | 9.4 ms | 14.3 ms | 142 | 30,288 |
| Selected Central layer | 119.94 | 9.2 ms | 15.3 ms | 226 | 387,066 |

Both samples are foreground and taken after the bake/build/assembly exited. Refresh-capped desktop results show a runnable prototype, not a GPU speedup or mobile guarantee. The added cost is 84 draw calls and 356,778 indices at this view. Source proportions, approximate hardware, static people, inherited unsampled signs and repeated saved posters remain visual limits.

Forward/backward normal-player reference checks select the original Sheung Wan cube, Central's separate cube and the original cube again, each ready with one resident cube; outside the sections intensity is zero. The final installed owner is verified against its selected manifest and the byte-identical catalog. The full-service library still selects A246 and reaches START normally.

The installed player drove from the siding through Central and into the continuation, then stopped under emergency braking at 2909.996 m with 350 kPa cylinder pressure. Moving/traversal p95 was 9.4 ms; maximum traversal streaming frame was 96.3 ms, with none over 100 ms. Runtime/audio errors and delivery failures were empty. The traversal passed scheduled stops and exceeded the line limit before braking; it is a streaming/control check, not timetable-driving acceptance. `installed-drive.json` retains that limit and the actual trajectory state. Its reflection contribution is zero beyond Central, with one retained cube and earlier scenery evicted.

Ordinary station navigation then loaded Central at 1420 m. All 20 resident leaf nodes reached open fraction 1 (sample opposing travel ±1.1844 m), then closed fraction 0 with positions equal to their saved closed poses. The appended glass shares those moving meshes. Cab brightness follows the retained boundary curve (0.7667 at this stop), with no reported runtime/audio errors. Open/closed reports, the station cab screenshot and `installed-verification.json` retain this check. Final review screenshot: `installed-1360.png`; the in-app tab is left Ready at that camera.

Verification includes the focused 56-test rendering/ownership/fixture/authoring run, a final 20-test saved-lighting/figure/publication run, typechecking, hosted build, the committed fixture browser check and canonical saved-content verification. Source Settings browser-test edits remain untouched. The generic renderer change is committed separately. Central is the final station in this checkpoint; extending Admiralty or other stations requires Arthur's next review decision.

The private previews/caches are stopped and the portable Blender mount/download removed. Saved bakes, inputs, candidates, evidence and recovery trees remain. No one-off authoring or capture launcher is retained; useful authoring/verification behavior is documented as reusable tools. The user's normal localhost:5173 server remains running.

## Full-platform illumination correction

Arthur's 8 November review found that the station was illuminated only near the screen doors. The earlier recipe placed downward emitters at local x=2.4/4.5 m, while some source floors and ceilings extend to approximately 21/22 m. The missing light at the back of the platform and on ceiling undersides was a bake-coverage problem.

The [full-platform plan](../../tools/remaster/plans/central-platform-lighting.json) pins the installed `c645858e…` predecessor and its previous bake. The shared authoring helper samples the intersection of horizontal source floor and ceiling triangles, excluding gaps and unsupported areas. At Central it adds 100 downlights in the deep platform and 176 upward ceiling fills to the existing 160 emitters: **436 offline area emitters**, with no new runtime light pool. Cross-platform/longitudinal spacing is 4/5 m, additional downward energy 140 W and upward fill 30%. These are art-directed approximations, not measurements of the real station. One batched mesh of steady diffuser fittings is appended per selected chunk.

Relighting restores only the explicitly saved static bake nodes to their retained pre-bake mesh indices. Original geometry storage, moving leaves, finishes and all 56 posed commuters remain exact. Only Central's saved reflection cube is replaced; its range/intensity and Sheung Wan's section are retained. Exposure, fog, cab response, scenery streaming and every operating field remain exact. Repeated relighting retains the fitting layout and replaces the previous coverage emitters rather than accumulating duplicates; changing saved fitting spacing requires a new authoring pass.

The fresh station-authoring path now uses the same coverage helper, preventing the shallow-door-row assumption in subsequent uses of this reviewed module recipe. Pure geometry tests cover wide platforms, reversed winding, ceiling gaps, missing floors, negative coordinates and invalid profiles. Static reset tests reject moving targets, source-pose drift and retained-geometry changes. The fresh original-authoring and current relighting preparations produce the same 436 physical emitter positions/parameters; `coverage-verification.json` retains that comparison.

The private study is `reference-content/remaster/studies/central-platform-lighting-2026-11-08/`; browser/audit evidence is `test-results/central-platform-lighting-2026-11-08/`. The 2048²/64-sample preview established full-depth coverage in the in-app browser at 1295/1360 m but was too grainy for delivery. It is a private study, not an installed candidate. Final raw bakes retain 4096²/256-sample quality and use the same 3072² runtime atlas limit as the preceding station layer.

The final saved candidate is **`reference-content/remaster/candidates/island-central-showcase-v4/`**, manifest SHA **`406bcc1d9d4906d59437642c845edca1db1d56c9276c15b56d506ead1b329e43`**, superseding the v3 selection above. Its owner contains 334 pinned files / 176,313,551 bytes, including preserved historical inputs and 4K assembly images; that total is not the active browser working set. The final bake configuration SHA is `36332d3a9d39d56607210415235758736931f34498e2ae7dee4827031cd34c84`. Both chunks retain **100%** independent source-surface coverage. Active runtime map dimensions remain 3072² each, or 72 MiB RGBA together before mipmaps. The corrected Central cube is `334ea2a276f370a64ccea6af9397a12fbbe5ab02b8b1743db3da80afd6f98d32.env`.

The final preservation audit confirms 315 historical non-replaced file pins exact, 51 of 53 scenery mesh assets exact, original geometry storage and all existing node poses/hierarchy retained, all 60 moving leaf mesh identities retained, and saved figure proof/mesh identities unchanged. All other service/scenery fields and Sheung Wan's reflection section are exact. Canonical staging passes with 235 launches, 41 owners, 123 variants and 39,273 pinned files, retaining the byte-identical catalog and independent source pilot.

Final in-app samples at 1295 m, 1280×720, after baking/staging exited:

| Lighting | FPS | p95 | Maximum | Draw calls | Active indices |
| --- | ---: | ---: | ---: | ---: | ---: |
| Preceding v3, matched current-session check | 107.46 | 11.2 ms | 35.1 ms | 226 | 387,066 |
| Full-platform v4 | 102.21 | 11.8 ms | 28.7 ms | 228 | 390,666 |

These are single foreground ten-second desktop samples, not a mobile guarantee or proof of a causal speed difference. The fitting addition costs two calls / 3,600 active indices at this view. The two active map PNGs total 14,082,966 bytes versus 12,732,238 previously, about 1.29 MiB more compressed data; decoded map dimensions remain exact. Total GPU residency is not measured.

Guarded local activation uses `stage-v4/` under the correction study. Its `original-public/content/` is a partial recovery tree holding v3 and the prior catalog, not a playable library. Every installed owner output pin matches v4; catalog bytes remain exact. Matching installed 1295/1360 m screenshots show the lit ceiling and back platform. A 25 m/s reference-camera pass from 1175 to 1731.7 m samples the moving station at 1339.6 m and exits Ready with empty warning/error logs. The narrow automatic stop-position wait missed its target window; the scan was manually paused at the recorded final position. This is scenery traversal evidence, not a train-driving replay.

Ordinary **Play → Stations → Central** navigation succeeds, with running audio, Ready delivery, the new cube ready at intensity 0.85 and one resident environment. All 20 resident screen-door leaves reach open fraction 1 and then closed fraction 0 at their exact saved closed poses. Cab brightness remains 0.7667. Runtime/audio errors are empty. Normal-player p95 is 9.2 ms; station jumping produces one 104.9 ms streaming frame, and initial startup includes a 790.8 ms frame before first presentation. These outliers remain in the saved report. Jumping directly from the initial Start dialog waited on suspended audio in this review; pressing Play first avoids the already documented in-app startup caveat. No renderer/audio/player change was made for this lighting correction.

Verification: 23 focused authoring/figure/publication tests, typechecking, real fresh-authoring preparation, repeated relighting preparation, full preservation audit, canonical stage/activation and installed in-app review. Repeating preparation retains exactly 436 physical emitters and adds no fitting nodes or meshes. This content-only correction does not rerun the application fixture/build; earlier runtime checks are recorded above. The unrelated Settings browser-test edits remain untouched.

The final review tab is left at the requested installed 1360 m view. Private previews/caches are stopped; portable Blender, its installer and the temporary process sample are removed. Saved bakes, input plans, source snapshots, candidates, evidence and recovery trees remain. No one-off executable script is retained. The user's normal 5173 server remains running. New visual acceptance is pending; stop before enhancing another station.
