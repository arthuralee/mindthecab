# Piccadilly material and station-wall pass

## Knightsbridge fidelity pilot

The current high-fidelity pilot starts from the installed announcement-bearing owner, rather than the historical visual candidates below. `fidelity-plan.json` pins that manifest, one complete service and 46 reviewed meshes. It adds baked Knightsbridge lighting, source-fitted fluorescent fittings, a local saved reflection cube, roughness variation, tunnel lining ribs/conduits, rail profiles and a supported train-front spotlight. Other station surfaces retain the existing artwork. The accepted 1973 Stock train, current PCC announcements, placement poses and operations are retained.

```sh
node --import tsx tools/piccadilly-remaster/fidelity.ts prepare public tools/piccadilly-remaster/fidelity-plan.json <fresh-work>
<official-blender> --background --factory-startup --disable-autoexec --python-exit-code 1 --python tools/remaster/bake-scene-lighting.py -- <fresh-work>/bake.json
node --import tsx tools/piccadilly-remaster/fidelity.ts finish <fresh-work> <fresh-lighting-candidate>
# Pin that candidate's actual manifest hash in fidelity-figures.json first.
node --import tsx tools/remaster/author-static-passengers.ts <fresh-lighting-candidate> tools/piccadilly-remaster/fidelity-figures.json <fresh-figure-candidate>
node --import tsx tools/remaster/route-sibling.ts stage <fresh-figure-candidate> <fresh-stage>
node --import tsx tools/content/preview.ts <fresh-stage>/public 4197 --isolated
# After fixed-view, motion, normal-player and cost review:
node --import tsx tools/remaster/route-sibling.ts activate <fresh-stage>
```

Private inputs and saved results are required; this is not the fresh-checkout development workflow. The selected result is `piccadilly-fidelity-figures-v4`, built from lighting-v4/work-v6. Do not regenerate it for publication. Raw bakes, retained poses, tool snapshots and preservation evidence live under `reference-content/remaster/studies/piccadilly-fidelity-2026-11-24/`; source figures remain in the saved Island study pinned by the figure plan. The full pilot is a separate local sibling with user visual acceptance pending.

`savedRouteCandidate.ts` clones a pinned current variant and its owned runtime closure, preserving raw import evidence and archival evidence bytes. `inheritedEvidence.ts` keeps historic owner URLs inside provenance rather than treating them as live dependencies. `meshNormals.ts` repairs explicitly reviewed shading normals before lighting legacy unlit geometry; original position/UV/index storage is retained. Knightsbridge's curved surfaces contained alternating reversed vertex normals, which otherwise produced dark triangle bands. Radial normals require an explicitly reviewed circular cross-section; do not apply this policy indiscriminately to imported meshes. Tunnel profile points are ordered along each half-section, with a continuity guard against diagonal ribs.

The optional third argument to `finish` selects an earlier saved bake workspace only when the complete geometry and lighting configuration matches. Changed normals, fixtures or emitter energy require a new bake. Runtime uses saved maps/cubes and one shadowless spotlight, with no live station-light or reflection-capture pool.

```sh
npx vitest run tests/remaster-material-author.test.ts tests/remaster-mesh-normals.test.ts tests/saved-route-candidate.test.ts tests/remaster-route-sibling.test.ts tests/static-figures.test.ts tests/piccadilly-rails-recovery.test.ts
npm run typecheck
npx tsc --noEmit --strict --skipLibCheck --target ES2022 --module ESNext --moduleResolution Bundler --lib ES2022,DOM tools/piccadilly-remaster/fidelity.ts tools/remaster/savedRouteCandidate.ts tools/remaster/author-static-passengers.ts
```

See [pilot review and costs](../../docs/reports/piccadilly-fidelity-pilot.md). This section supersedes the older candidate commands for new lighting work; it does not approve new art or authorize runtime changes or production publication.

### Way-out signs and end wall

`wayfinding.ts` layers explicit saved vector artwork over the fidelity candidate. `wayfinding-plan.json` pins three source meshes and every image binding. It redraws the ordinary and Knightsbridge destination signs with the original right arrows/text, and replaces the shared saturated end-wall brickwork with neutral ceramic tiles, a restrained cabinet and a quieter portal surround. TfL's [Underground Signs manual](https://foi.tfl.gov.uk/FOI-0092-2526/lu-signs-manual.pdf) supplies visual inspiration; the locally rendered Gill Sans is an approximation, not New Johnston. The source tunnel aperture's entire alpha envelope is retained. Geometry, source UVs, placement poses and all previous lighting/figures/audio remain exact.

```sh
node --import tsx tools/piccadilly-remaster/wayfinding.ts reference-content/remaster/candidates/piccadilly-fidelity-figures-v4 tools/piccadilly-remaster/wayfinding-plan.json <fresh-wayfinding-candidate>
node --import tsx tools/remaster/route-sibling.ts stage <saved-wayfinding-candidate> <fresh-stage>
```

Review matching views at 72,535 m (signs) and 72,581.7 m (end wall), plus a shared end-wall placement at Manor House. Use the normal sibling activation after runtime review. This layer affects only the pilot: 14 common sign placements, one destination sign and four shared end-wall placements. Main Piccadilly remains unchanged. Saved `piccadilly-fidelity-wayfinding-v3` contains five new PNGs and adjacent authoritative vectors, not a new bake; it adds no draw calls or geometry. Private study/evidence: `reference-content/remaster/studies/piccadilly-wayfinding-2026-11-24/` and `test-results/piccadilly-wayfinding-2026-11-24/`. New artwork awaits review. See the [follow-up report](../../docs/reports/piccadilly-fidelity-pilot.md#wayfinding-and-end-wall-follow-up).

## Full-route extension

`full-route-plan.json` records the accepted wayfinding-v3 checkpoint, the user's route-wide authorization, exact station mesh/material selections and a separate plan for each mirrored/special end section. It adds 24 saved module bakes across the remaining 19 tube stations, retaining Knightsbridge's accepted geometry, lighting, cube, signs and figures. The two outdoor stations retain daylight presentation and receive the shared rail/crowd/wayfinding improvements. All three retained service variants share the station inputs; source-specific schedules, stops, announcements, signals and parked trains remain their own.

```sh
node --import tsx tools/piccadilly-remaster/route-lighting.ts prepare <accepted-saved-candidate> tools/piccadilly-remaster/full-route-plan.json <fresh-lighting-work>
node --import tsx tools/piccadilly-remaster/route-lighting.ts bake <lighting-work> <official-blender> [last-job-id]
node --import tsx tools/piccadilly-remaster/route-lighting.ts finish <lighting-work> <fresh-lighting-candidate>
```

The resumable bake command verifies prepared input/config/report hashes and refuses partial failed bakes. Completed reports are reused, never regenerated. `tubeStation.ts` is the shared inspected 25 m circular-module recipe, also used by the pilot author: explicit material selections, reviewed radial normals, source-fitted mirrored fittings and offline wall/ceiling fill. The shared `runSavedLightingBake` process launcher is reused from the station batch tooling. No Island geometry recipe is applied to these tube modules.

Finish consumes every saved report/map, retains original geometry storage/poses, assembles static lightmaps through the shared verifier and adds ordered nonoverlapping station cubes. It preserves the accepted cube and all unselected assets. Runtime uses one local cube at a time; there are no live fixture lights or captures. The global spotlight/cab response and earlier tunnel/track detail remain exact.

The remaining signs/end-wall plans and crowd plans are `full-route-wayfinding.json` and `full-route-figures.json`. Bind only their parent-manifest fields to the verified preceding layer; all selected source mesh/image hashes must remain unchanged. The wayfinding author accepts an optional fourth saved-cache candidate, validating source/image/vector/output pins before reusing raster artwork. Current interchange messages and direction arrows are explicit plan data. The figure author supports per-asset platform facing and source-hash-reviewed node anchors for composite crowd sheets; below-floor inverted source sheets must not become extra people. Preserve earlier figure/wayfinding evidence under their plan-specific archive keys.

`extendSavedRouteVariants.ts <public-root> <saved-appearance> <pinned-extension-plan> <fresh-family>` carries saved appearance to explicitly listed services only when the native identity **and actual original saved asset bytes** match. New variant documents retain their own recordings, stop times, operations and import evidence. Extra siding rails use explicit source pins and the shared append-only rail recipe. The publication parent remains the installed accepted checkpoint, with per-layer ancestry retained; normal `route-sibling.ts stage` and `activate` follow runtime review. This author does not upload or replace the original main family.

Use the [full-route review report](../../docs/reports/piccadilly-full-route.md) for the selected saved candidate, actual coverage, measurements, recovery and remaining limitations. Saved bakes, source-bound plans, poses, vector outputs and tool snapshots are authoritative; publication never starts image generation or Blender. Private study: `reference-content/remaster/studies/piccadilly-full-route-2026-11-24/`.

## Photographic reference refinement

`photo-reference-plan.json` binds the user's Green Park photograph, the installed full-family checkpoint and the current unlit main-family shells. It selects 25 underground module inputs, 20 station reflection sections and 91 source-bound artwork treatments. The brighter neutral lining retains station accent bands/names/motifs; shared paving also reaches outdoor platforms. It is an atmosphere/material correction, not a surveyed rebuild or permission to replace each station's identity with Green Park's.

The existing batch author accepts optional `geometrySource`, `surfaces`, per-job `materialFactors`/`lightingStyle` and `allVariants`. Unlit geometry input requires an exact source manifest/mesh hash and matching native identity; current mesh pins guard the installed checkpoint. This avoids stacking new fixtures over old bakes. The continuous tube recipe retains the source envelope and adds one long fluorescent spine plus a dark cable tray. Explicit `replacedFixtureMaterials` selections replace reviewed native strip/bracket faces on active mesh copies; original mesh/accessor/buffer storage and node poses remain saved. Never suppress whole shells or infer fittings from filenames. Russell Square and Hyde Park Corner need this replacement because their unlit source shells already contain physical strip fittings. Source alpha apertures survive across the full image envelope. Runtime still uses saved lightmaps and one local cube, with no live station lights.

```sh
node --import tsx tools/piccadilly-remaster/route-lighting.ts prepare <saved-full-family> tools/piccadilly-remaster/photo-reference-plan.json <fresh-work>
node --import tsx tools/piccadilly-remaster/route-lighting.ts bake <work> <official-blender>
node --import tsx tools/piccadilly-remaster/route-lighting.ts denoise <work> <official-blender> <saved-denoised-root>
node --import tsx tools/piccadilly-remaster/route-lighting.ts finish <work> <fresh-candidate> <saved-denoised-root>
```

The denoise stage runs `tools/remaster/denoise-saved-lighting.py`: Blender's image-only Open Image Denoise compositor filters the **linear HDR** bake, then encodes ordinary sRGB runtime pixels with the original radiance scale. Original EXRs/RGB, UV geometry and probes remain unchanged. Derivatives pin source reports/raw radiance, output EXR/pixels and the executed denoiser; changed files or incomplete derivatives fail assembly. Image-only filtering lacks albedo/normal auxiliaries, so review lettering, island edges, floor markings and smooth walls. Cubes retain the original separately rendered HDR probe inputs. Increasing texture dimensions or blurring game output does not substitute for this review.

Optional `--follow` on `denoise` consumes completed saved bakes while the separate bake command continues. It waits up to ten minutes per expected job, verifies the prepared configuration before use, and resumes only exact completed derivatives. Partial failures remain for explicit recovery; final assembly still requires every selected job.

`allVariants` applies appearance only to matching actual shared asset bindings and handles each service's own outdoor/prop meshes separately. Stops, recordings, placement poses and service-specific operations remain their own. New evidence archives external source identities under provenance and retains preceding approvals. The generic sibling stage/activate guards and pending user visual review remain required; this workflow does not publish production.

The continuous-lighting finish uses satin roughness 0.78 on the selected lining materials and cube intensity 0.4. Source UVs wrap through both halves of the lining atlas; the earlier two-band roughness mask can create overly sharp reflected light strips. The shared saved-lighting assembler accepts an optional source-material-index callback on its baked copies, leaving original materials/geometry and diffuse radiance intact. Final source vectors and per-variant coverage are saved beside/in the candidate. See [the photographic review report](../../docs/reports/piccadilly-photo-reference.md).

`photo-fixture-correction-plan.json` records the four targeted replacement bakes over the saved full photographic candidate. A partial layer replaces only its two complete reflection ranges, retaining the other 18 cubes. Optional `publicationParentManifestSha256` must match the saved source or its recorded publication parent, so these uninstalled authoring layers retain the same guarded installed checkpoint. Prior lighting layers remain in `routeLightingAncestors`; generic staging still verifies the live target/catalog/source. Use a fresh prepare/bake/denoise/finish sequence for fixture geometry changes, never reuse old radiance.

Private study: `reference-content/remaster/studies/piccadilly-photo-reference-2026-11-25/`. Keep the supplied reference/provenance, original bakes, denoised derivatives, source-pinned plans, actual executed tools and browser comparisons. Never regenerate these during publication.

## Separate irradiance and restored surface detail

Arthur authorized shared renderer support on 25 November 2026 after the combined photographic lightmaps softened colour detail. `irradiance-pilot-plan.json` reviews Green Park first; `irradiance-full-plan.json` expands the checked treatment to 25 modules/20 stations and all three variants. Both pin the saved photo-full-v4 checkpoint and current unlit source geometry. Native fixture replacements from the photographic repair remain explicit.

Use the same `route-lighting.ts prepare`, `bake`, `denoise`, `finish`, sibling `stage`, isolated preview and guarded `activate` commands above. Optional `lightingMode: "irradiance"` saves direct/indirect illumination without colour, and the shared assembler marks the resulting materials `bakedIrradiance`. Raw mesh/report mode must agree; never relabel a colour-bearing map. Old plans/bakes retain the combined diffuse default. Denoising filters only illumination on the new path.

Optional `surfaceDetail` adds restrained neutral ceramic/paving variation and lower-wall joints while protecting dark lettering and saturated artwork. `resolutionScale: 2` rerenders authoritative vectors with the same viewBox/footprint at twice the linear texel density. Source alpha is reapplied across the full normalized envelope. Floor/edge UV repetition stays original and is no longer baked into the lower-density lighting atlas. No normal-map/shader sharpening substitutes for legible source artwork. Current target is 4096×1024 lining artwork and 1536² lighting, compared with 2048×512 art / 3072² combined bakes; audit the complete active texture budget and actual browser timings before delivery.

The Green Park pilot keeps 342 calls / 1,560,840 indices, 60.01 FPS and p95 18.4 ms at 1310×983, compared with baseline 60.00 / p95 17.5. The slight p95 difference and 60 Hz cap are bounded desktop evidence, not mobile acceptance. Keep the existing saved reflection sections, headlight, station identities, operations, PCC audio and train unchanged. Private inputs/results: `reference-content/remaster/studies/piccadilly-irradiance-2026-11-25/`. All new art remains pending user visual acceptance; no production publication is authorized by this pass.

## Historical material pass

The accepted pilot can now be extended with the source-pinned full-route workflow above; historical material-only outputs still must not replace newer announcements or saved lighting.

The later [card announcement layer](../content/announcement-layers.md) intentionally changes route audio in both editions. Its exact saved candidate is separate from the visual candidates below. Current owners contain that audio layer; these older visual snapshots retain their original source/parent guards and need an explicit rebase before another visual activation. Do not loosen those guards or use an older visual snapshot to erase newer announcements. Generic family reaggregation preserves and verifies the card layer.

Content-only offline authoring for the saved three-variant Piccadilly family. The explicit source image URLs/hashes and recipes are in `material-plan.json`. It does not alter the application, source library, train, operations or recordings.

The saved candidate is `reference-content/remaster/candidates/piccadilly-material-v5/`. The saved generated sky and exact built-in ImageGen prompt are in `reference-content/remaster/candidates/piccadilly-sky-v1/{london-sky.png,generation.json}`. Saved output files are authoritative. The sky is a general London suburban atmosphere, not a surveyed panorama. Packaging never generates missing images.

Explicit authoring requires a **fresh** output directory and the saved sky plus its adjacent `generation.json`:

```sh
node --import tsx tools/piccadilly-remaster/author.ts public <fresh-candidate> reference-content/remaster/candidates/piccadilly-sky-v1/london-sky.png
```

The author checks every source pin and the family snapshot. It saves six source-image mappings (four unique replacement images), metre-based retaining-wall/ballast UVs, 108 treated mesh mappings, 416 crossed-quad repairs and per-variant coverage. Shared station resources affect all referencing variants; authored placements, alignment and operational documents are checked unchanged. Crossed-quad repair only handles expanded, coplanar, self-intersecting four-corner faces; valid/concave/noncoplanar faces remain. Original UV-to-corner associations and triangle counts stay intact.

Generic saved-sibling packaging consumes the already saved candidate:

```sh
node --import tsx tools/remaster/route-sibling.ts stage reference-content/remaster/candidates/piccadilly-material-v5 <fresh-work-root>
node --import tsx tools/content/preview.ts <fresh-work-root>/public 4197 --isolated
# After runtime review; this registers the local sibling and retains the original.
node --import tsx tools/remaster/route-sibling.ts activate <fresh-work-root>
```

Staging checks candidate pins, source identity, complete closure, operating fields, placement poses, dependency identities and nonvisual asset bytes. Catalog additions clone each existing launch and reuse its accepted train. Activation checks both live and staged hashes, backs up the prior catalog/target and changes only the sibling owner and catalog. A concurrent change requires restaging. Stop previews after review; an activated stage is partial because its owner was moved into `public/`.

Original artwork/signs, passengers, other scenery and remaining inherited import limitations are retained. The Wood Green source dependency `Object/lusigs/tb/shunt_tun.csv` remains genuinely absent with no package-scoped candidate; this pass introduces no new omission or signal substitution. New art awaits user visual acceptance.

```sh
npx vitest run tests/remaster-crossed-quads.test.ts tests/remaster-route-sibling.test.ts tests/piccadilly-rails-recovery.test.ts tests/piccadilly-announcements.test.ts
npx tsc --noEmit --strict --skipLibCheck --target ES2022 --module ESNext --moduleResolution Bundler --lib ES2022,DOM tools/piccadilly-remaster/author.ts tools/remaster/route-sibling.ts tests/remaster-route-sibling.test.ts
```

Runtime and reaggregation evidence, costs and current review status are documented in `docs/reports/piccadilly-material-remaster.md`. Full generic family reaggregation was checked to retain the saved binary hashes and explicit per-variant material/approval evidence. No production upload is part of this pass.

## Station artwork layer

The station-texture follow-up is saved as `reference-content/remaster/candidates/piccadilly-stations-v6/`, layered over the unchanged material-v5 inputs. `station-plan.json` pins 92 source image bindings for 20 underground stations plus shared platform surfaces. New vector-authored art replaces the selected wall atlases, nameboards, roundels and paving; decorative advertisements are new generic designs. Station colour families and simplified tile motifs remain, with original art retained in the original family and saved parent. The other source props, passengers, wayfinding/interchange signs and specialised end pieces remain inherited art.

```sh
node --import tsx tools/piccadilly-remaster/stations.ts reference-content/remaster/candidates/piccadilly-material-v5 tools/piccadilly-remaster/station-plan.json <fresh-station-candidate> [verified-prior-station-candidate]
node --import tsx tools/remaster/route-sibling.ts stage reference-content/remaster/candidates/piccadilly-stations-v6 <fresh-work-root>
```

Authoring saves actual PNG/SVG outputs, dimensions, hashes, source bindings, tool pins and per-stop coverage. The optional texture cache requires the same pinned parent and validates source hashes, actual SVG recipe hashes, saved vector hashes and PNG output pins. A changed recipe rerenders only that image. Alpha is reapplied from the full source UV envelope; it is never inferred from the new artwork or aspect-ratio cropped. Paving retile preserves geometry and the original cross-platform U/safety-stripe positions. Exactly matched opaque source cream infill is calibrated to the corresponding ceiling palette; textured, dark, coloured and transparent materials remain untouched.

Packaging only copies saved outputs. It refuses a layered update if the live remaster differs from both the recorded parent and the exact saved output. A deliberate future rebase requires comparing and pinning the current parent, rather than overwriting newer art. Original services and accepted train selection remain unchanged. `STATIONS.json`, `STATION-MAPPINGS.json` and `station-approval.json` are explicit per-variant evidence, retained by generic family aggregation. The current candidate awaits user visual acceptance.

Additional checks:

```sh
npx vitest run tests/piccadilly-station-uv.test.ts tests/piccadilly-station-materials.test.ts tests/remaster-texture-alpha.test.ts tests/remaster-route-sibling.test.ts
```

See `docs/reports/piccadilly-station-textures.md` for the in-app review, preservation checks, resource costs and scoped local activation. No source import, generated binary or one-off launcher belongs in Git.
