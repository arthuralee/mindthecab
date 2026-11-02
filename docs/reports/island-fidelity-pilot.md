# Island Line: Sheung Wan fidelity pilot

Locally installed on 1 November 2026 as an experimental sibling, awaiting Arthur's visual acceptance. The accepted route and default remain intact. No production upload or application/runtime changes.

Launch: `island-line-full-remastered-a246-remastered-fidelity-pilot`. Route: `island-line-full-remastered-fidelity-pilot`, family `island-line-fidelity-pilot`. Source: `island-line-remastered/island-line-full-remastered`; unchanged train: `a246-remastered`.

## Actual improvement and scope

Five source-pinned 150 m chunks cover 150–900 m, including Sheung Wan and adjoining tunnel. The full 0–7900 m service is retained. The other 48 scene assets are semantically identical after owner-URL relocation. Track alignment, platform envelope, station artwork, source node transforms/names, moving screen-door leaves/bindings, service operations, train and recordings are retained.

Saved additions include generated concrete albedo; designed normal/roughness maps; six generated passenger cutouts replacing the blurred incidental billboards; track clips/baseplates; slotted drainage; source-profile-fitted cables, supports and junction boxes; shallow wall/ceiling joints; steel fixture edges and luminous ceiling cards. Long concrete faces receive sampled vertex shading offline. Static additions are batched by material, with indexed faces and compact vertex colors. These are artistic hardware/shading approximations. The ceiling cards do not cast light; no shadow maps, reflection passes or extra dynamic lights were added. Existing streaming and lighting settings remain exact.

The first pass made concrete too uniformly bright and used excessive detail geometry. The final pass darkens the platform face, textures sleepers, adds restrained baked shading, fits hardware to the actual curved source wall and reduces added geometry from about 24.1 MB to 13.3 MB across the five chunks. Final owner: 258 pinned files / 35,262,278 bytes. Six shared new textures occupy an estimated 13,983,744 RGBA bytes before mipmaps/driver copies. The runtime's service-texture estimate omits maps referenced only by glTF; it must not be used as the complete texture cost.

## Evidence and performance

Private evidence is under `test-results/island-fidelity-pilot/`:

- `baseline-profile/`, `v1-profile/`, `v3-profile/`: matched foreground Chrome views at 317.5 and 700 m, 1440×900, cab/HUD off. The source and intermediate pilots stayed near 120 FPS. At 317.5 m, draw calls rose from 83 to 88; v3 p95 rose from 9.1 to 9.9 ms. V3 screenshots include ordinary evidence and clean capture-side views.
- `in-app/drive.json`, `drive.png`: final v4 normal driving in the in-app browser from the siding, through the pilot and into unchanged continuation, then emergency braking to rest at 994.17 m. Moving-frame p95: 9.2 ms; largest traversal streaming frame: 66 ms; zero traversal streaming frames over 100 ms. Brake cylinder reached 350 kPa. Runtime/audio errors and delivery failures were empty. This was a traversal/braking review, deliberately passing Sheung Wan; it is not a successful scheduled station-stop replay.
- `in-app/installed-317.5m-performance.json`: final installed route on the normal localhost:5173 server, in-app browser, 1024×768, foreground, cab/HUD off. Ten-second sample: 119.93 FPS, p95 9.1 ms, maximum 15.3 ms, 88 draw calls, three loaded scene chunks. This is a local static sample, not a mobile, GPU-time or network-startup guarantee. Different viewport/browser samples are not a matched speedup comparison.
- `in-app/installed-317.5m.png` and `library-launch.png`: final scene and ordinary library selection of **Island Line — Fidelity pilot**, reaching START with the unchanged A246 train on localhost:5173. The installed preview is left open in the in-app browser.
- `v4-drive/` and `final-drive/` retain failed automation evidence. An initial review incorrectly expected a normalized cab; A246 actually uses `saved-dimensional-cab`. Later station-jump reviews stalled with scenery ready and AudioContext suspended. A normal in-app run succeeded. Full station-door interaction acceptance remains outstanding; source door nodes and bindings are mechanically retained. Experimental browser-review extensions were removed after review; they are not a supported workflow.

The later in-app Save frame download wait stalled and was interrupted. No completed in-app baseline download or matching in-app source performance comparison is claimed. Final installed viewing uses ordinary screenshots, avoiding that download path.

## Saved inputs, publication and preservation

Authoring tool: [author-island-fidelity.ts](../../tools/remaster/author-island-fidelity.ts); shared geometry: [sceneDetail.ts](../../tools/remaster/sceneDetail.ts). [Pinned plan](../../tools/remaster/plans/island-fidelity-pilot.json) and [image prompts/provenance](../../tools/remaster/plans/island-fidelity-pilot-prompts.md) are versioned. Saved output, not a prompt rerun, is authoritative.

Private final candidate: `reference-content/remaster/candidates/island-fidelity-pilot-v4/`. Inputs/studies: `reference-content/remaster/studies/island-fidelity-pilot-2026-11-01/`. Source manifest SHA: `42537419978a6fbf03ff04196dd8807b19188ae077ea0341cbf553078f77e8b1`. Final candidate manifest SHA: `5d8c4ecbbae7f5ade62573f69e528720991932227e9135094d637213880c6c4b`.

The ordinary guarded sibling publisher activated only the new owner and additive catalog rows. Backup: `stage-v4/original-public/content/` under the study directory. A second guarded `stage-v4-labels/` publication supplies the explicit Fidelity pilot family-card label with identical owner bytes. The stages are partial after activation; do not serve them as complete libraries. `preservation-and-textures.json` verifies every original route/launch row, all trains and default are exact, plus all 48 unchanged meshes. Source manifest and staged/catalog guards passed. Canonical verification passed: 234 launches, 40 packages, 122 variants, 38,940 pinned files. Eleven focused authoring/batching/publication tests and typechecking passed. No full application suite was needed for this content/offline-tool change. The pre-existing Settings edits in `tests/browser/content-service.mjs` remain untouched.

## Next visual gains

The experiment is visibly sharper, but remains short of the generated concept. The largest next gains are station-scale baked light/contact shading, better high-resolution station wall/floor artwork and advertisements, refined door seals/bevels and restrained reflection data. Keep the inexpensive atlas/batching approach and measure each station slice before extending the whole line. New shared renderer capabilities require their own scope and authorization under the content workflow. Static passengers, approximate relief alignment, inherited artwork and the visible transition back to untreated scenery remain disclosed limits.
