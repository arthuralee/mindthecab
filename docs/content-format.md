# Canonical railway content

The simulator's source of truth is a saved, versioned modern content package. BVE files are import inputs and provenance; the browser does not interpret RW/CSV commands, train configuration files, native DLLs or animation expressions. New source formats should add adapters to the importer rather than new game runtimes.

The authoritative lifecycle and unsupported-feature decision policy are in [Content workflow contract](content-workflow.md). Source BVE imports must produce playable originals; remasters publish separately into that same library.

## Data boundary

The existing package contains a manifest, normalized service and train JSON, cab data, glTF geometry, converted textures and browser audio. Keep those contracts shared across Hong Kong and NYC content. Numeric operating fields use SI units. Source paths, hashes and line numbers remain available for diagnostics, without controlling browser behavior.

| Saved data | Meaning |
| --- | --- |
| Manifest | Package identity, build identity, file hashes, provenance and presentation references |
| Service | Track geometry, scenery placements, stations, timetable, route events and selected train |
| Train | Traction curves, brakes, mass/formation, controls, motor tables and sound bindings |
| Cab | Supported display elements and their bindings to simulation values |
| Visual assets | glTF meshes/materials, texture files and explicit state bindings |
| Import report | `IMPORT-REPORT.md` groups recovery categories and examples; `IMPORT-REPORT.json` preserves complete source recovery and future remaster records |
| Cab delivery manifest | Saved dimensional cab glTF resources and declarative controls; legacy scene deliveries are offline migration inputs |

Runtime schemas may retain compatibility readers for earlier packages. Format-specific syntax belongs in source adapters. New cab or signal behavior should be represented by typed fields and finite supported behaviors, rather than by preserving executable source expressions for the browser to interpret.

Canonical route and train family manifests use schema version 2 with `kind: route` / `kind: train`. They live independently at `public/content/routes/<family-id>/manifest.json` and `public/content/trains/<family-id>/manifest.json`, selected by `/content/catalog.json`. Each contains `id`, `baseFamilyId`, `edition: original | remastered`, `variants` keyed by stable existing route/train IDs, and a family-wide union of SHA-256 file pins. Every variant has its own `id`; route variants select `variants/<variant-id>/service.json`, and train variants select `variants/<variant-id>/train.json` and optional `panel.json`. Variant presentation, delivery references and source/evidence records stay associated with that variant.

`assets/<sha256>.<extension>` deduplicates identical saved bytes within a family. JSON/glTF dependency URLs are rewritten to their final family locations before hashing, so semantically identical glTF copied from differently named old owners can share a file. Route scenery/audio stay in the route family; cab/train media stay in the train family. Each original or remastered family is independently self-contained, including unchanged continuation. References between siblings or between unrelated families are forbidden. Family and variant import reports remain saved and pinned; remastered families retain `REMASTER.md` at both relevant scopes.

The schema-1 catalog remains a variant/launch index. Items add `familyId`, `familyTitle`, `baseFamilyId` and `edition`; launches add `routeFamilyId` and `trainFamilyId` while retaining their existing launch, route and train IDs. Manifest URLs select family manifests. The loader selects the requested variant from each family and combines the selected owners in memory. Schema-1 owner manifests remain compatibility inputs; normal publication aggregates saved originals and separately staged updates into schema-2 families. Normalized service remains schema 2; train and panel remain schema 1. New typed cab data has its own schema-1 contract inside the panel. Newly supported panel2 content is normalized to image, lamp, digit-strip and needle primitives with explicit simulation subjects.

Source adapters currently cover the validated RW/CSV route subsets, B3D/CSV objects, BMP/PNG textures, train.dat, panel.cfg/panel2.cfg, sound.cfg and the selected extensions.cfg formation fields. Selected animated signal expressions compile offline to finite states and timed rules; arbitrary animation scripts and native DLLs remain unsupported. This is extensible format coverage, not a claim that every file using those extensions is supported.

Saved service JSON carries speed restrictions in metres per second, source signal definitions and their glTF placement bindings, and station arrival/departure cue asset IDs and departure cue durations. Arrival cues fire once per aligned station stop and reset with the service. Train JSON carries resolved sound roles and the supported brake/formation data. Source filenames may remain as diagnostic provenance; playback and signal behavior depend on normalized fields and package resources.

## Saved source operating extensions

CSV source text supports BOM-marked Unicode, argument wrappers, native declaration indices and character escapes. Offline conversion compiles weighted includes and random selections to hash-pinned saved choices with original-file/line mappings; packaging and the browser never expand source directives.

Optional train `sourceFormatVersion` preserves an OpenBVE 1.x numeric header suffix. Optional `notchDelays` supplies power/brake delay arrays indexed by the actual notch before the change, extending the final value for higher notches. Existing scalar `delays` remain compatible. Unversioned OpenBVE and versioned electric-versus-locomotive delay fields retain their native interpretation.

Route signal `genericPosition` supplies finite x/y metre offsets and yaw/pitch/roll radians for disclosed native compatibility heads. SigF defaults 0–8 preserve source section offsets and station departure holds; undeclared higher indexes follow native rejection rather than invented signal behavior. Custom animated signal rules still require a supported finite source mapping.

Optional `bufferStops` contains `{positionMeters, sourceLine}` records on the main alignment. The aggregate service prevents the train front from crossing a buffer, records impact speed and applies an emergency intervention. It does not model car deformation, derailment or rebound. Optional `destinationEvents` contains stable IDs, positions, player/AI/all applicability, forward/backward integer codes, trigger-once flags and source lines. Forward player services apply applicable forward codes, retaining `-1` as disabled; reset/station navigation restores the appropriate code. Backward codes and AI-only events remain saved for their own service scopes; this does not add reverse driving or moving AI trains.

The player and service/audio replay tools use `serviceConfiguration` to consume the same saved operating fields. Native `.Tr`, `.Transponder` and `.Pattern` records retain the existing explicit ATS/plugin limitation; they are not rewritten into ordinary speed limits and no native code executes.

## Audio delivery encoding

New hosting publications use native **16-bit FLAC** for all recordings, including one-frame silence, even when a particular file grows. The browser keeps the ordinary `fetch` → `decodeAudioData` path; no format negotiation, alternate decoder or route-specific behavior is introduced. Asset IDs, source paths/hashes, train sound-role names and arrival/departure cue bindings remain source identities. A source role such as `Motor0.wav` can therefore select an asset whose delivery URL is `assets/<sha256>.flac`; never rename source references or use extension fallback to select a different recording.

The final offline `flac16-v1` transform runs after source-bound repairs and family pruning. It retains rate, channels and frame count; keeps existing 16-bit FLAC bytes; promotes 8-bit PCM exactly; and explicitly records rounding/headroom changes for float, higher-precision and lossy-source decodes. Changed owners have optional `audioDelivery: {profile: "flac16-v1", reportUrl}` plus a pinned `AUDIO-DELIVERY.json` with input/output hashes and sample/conversion metrics. Runtime JSON references and pins/build IDs are rebuilt over the new bytes. Import/remaster approval evidence and non-audio resources remain exact. The schema remains compatible with earlier owners, which continue to load.

Canonical authoring packages and saved remaster/recovery inputs retain their pinned masters. The delivery builder writes a separate, complete public root; hosting ships that output. Do not activate delivery output over authoring inputs or replace source-hash guards with newly encoded hashes. This separation lets source-specific saved publishers remain exact while every future release uses the same audio format. See [the tools](../tools/README.md#shipping-audio) and [implementation evidence](reports/flac-audio-delivery.md).

## Import and remaster workflow

Catalog `title` and `familyTitle` are authored display text, not source filenames to reinterpret. `presentation.city` supplies the location label, `presentation.shortenedForTesting` supplies explicit coverage, and `presentation.theme` selects a shared `blue`, `red` or `orange` palette. The application renders these fields generically and uses catalog route/train titles for session menus and the driving HUD. IDs and `sourcePath` are opaque identity/provenance. The client must not expand abbreviations, infer editions or geography from IDs, strip filename suffixes, select route-specific checkpoints, or read authoring tables directly.

`content/library-metadata.json` is a versioned offline authoring table. The generic offline `applyLibraryMetadata` step preserves it during family/F publication and hosting selection. `tools/hosting/catalog-metadata.ts` publishes only titles, group labels, city/palette and coverage metadata; it rejects operating/identity/resource changes, retains prior catalogs and conditionally updates remote metadata without touching package versions or assets. Future label changes require this content operation, not a new application build.

1. Inspect an input package and choose an explicit service scope. Resolve its dependencies, units, encoding and supported semantics.
2. Convert source syntax into normalized route, train, cab and asset data. RW and CSV route adapters share construction semantics where they agree; source-specific differences remain explicit in the adapter.
3. Validate required references and operating behavior. Apply the authorized best-effort recovery categories in [the workflow](content-workflow.md#authorized-mechanical-recovery-25-october-2026): neutral materials, optional scenery-mesh omissions with operational alignment retained, muted unavailable media roles, valid cab bindings or generic cab, per-field formation geometry recovery, native ignored-token behavior for malformed empty/orphan tokens, disclosed native ATS limitations and reported timetable estimates. Save those recoveries in each owner’s `IMPORT-REPORT.md` and `IMPORT-REPORT.json`. Unknown required features outside that scope fail with actionable diagnostics including impact, meaningful play and shared-core implementation scope/cost; obtain a user decision for those new features. Invalid physics, critical track geometry and unknown operational signal rules cannot be silently substituted.
4. Save the normalized package with stable identities and provenance. Normal game builds consume these saved files; importing again is an explicit content operation.
5. A remastering agent works from the saved geometry and data, references and current review records. It saves its reviewed outputs and mappings. Generation and creative iteration are separate from ordinary packaging.
6. Publish a remastered route and any changed train/cab under their own IDs, manifests and asset namespace in the same content library, retaining the original. Reuse the original train when unchanged. Partial remasters include the unchanged continuation in that package and state their coverage.

Reimporting source is a deliberate update, not an implicit reset of authored work. Source-bound replacement mappings must reject changed or ambiguous targets. Saved remaster assets remain authoritative for their visual treatment; reproducing an old generation prompt is not a rebuild strategy.

## NYC compatibility checkpoints

The historical curated first F/R46 service targets Stillwell Avenue–Coney Island, West 8th Street and Neptune Avenue from the supplied SMEE local route. The work adds the source adapters and supported operating/display behaviors needed for that slice, then publishes through the same library and runtime used by the existing services. That checkpoint alone does not establish compatibility with all F-route variants or native-plugin features. Bulk import targets every selected route’s full declared extent and stop list; it does not reuse the three-stop slice as a shortcut. Current full-service outcomes and remaining limitations are recorded in the canonical catalog and import reports.

Verification covers source-derived geometry and events, train controls and brakes, cab readings, sounds, package dependency integrity, a complete service replay and an actual browser drive. Existing Hong Kong package identities and handling checkpoints remain regression checks. The separate NYC art preview and its saved candidates are not modified or presented as the playable imported route.

## Shared presentation data

Ordinary route placements may include `endMeters` when one saved glTF spans a route interval. Optional `sceneryWindow` specifies residency and required-visibility distances plus load concurrency. These control delivery only; track and operating data remain complete.

A service can carry `scenery` with clear/fog colours, far clip, anisotropy/FXAA and a light rig with distance zones. Every appearance parameter is saved in the route. `platformDoors` maps placement-local named nodes to slide vectors, travel and operational stop positions. The common renderer animates those bindings from the simulation. No route identity or remaster edition selects rendering behavior.

Optional `scenery.rendering` saves exposure, contrast, ACES tone mapping, bloom and an ambient-occlusion budget. Its `environment` references an owner-pinned `.env` reflection cube, intensity, optional rotation and a distance range with edge fades. Optional `scenery.lighting.fixtures` saves world-space point lights, their chainages and a bounded nearest-light pool (`maxActive`, 1–8). These lights exclude the cab. Omitted fields preserve the existing rendering path; see `src/content/scenery.ts` for validation limits.

Alternatively, `scenery.rendering.environments` declares 1–64 saved cubes with the same fields. Each requires a nonnegative distance range; entries must be ordered and nonoverlapping. It is mutually exclusive with the legacy `environment` field. The renderer binds one cube at a time, applies the authored edge fade, and prefetches at most one neighboring cube within 150 m. Materials are rebound before distant cubes are released; unready cubes contribute zero radiance. The nearest cube stays bound at zero intensity between sections, retaining the reflection shader variant. Every cube URL must be pinned by the selected route owner. These are saved reflections, with no live capture or added rendering pass.

Authored glTF PBR materials may set `extras.bakedDiffuse: true` to carry saved offline diffuse radiance in their emissive texture, with an independent UV set and standard emissive-strength extension. The renderer disables direct lighting on those surfaces and retains specular reflection. `extras.emissionOnly: true` similarly prevents direct light from washing out authored lightboxes. Reflection cubes for baked diffuse scenes should contain zero diffuse irradiance to avoid adding the same illumination twice. These flags are explicit material data and never inferred from names.

`brightnessEvents` carries strictly increasing `{positionMeters, value, sourceLine}` records, preserving exact source chainage and native 0–255 values normalized to 0–1. Repeated plateau points are retained; the final command at a shared position wins. Shared cab renderers interpolate these values by distance, apply a short visual fade and retain a 35% readability floor. Photographic backgrounds/physical controls dim; saved dimensional cabs scale their own lights and environment contribution, and unlit source cabs scale their material colours. Bound indicators, source additive glow, authored emission, alpha and the HUD retain their existing behavior. If native brightness events are absent, existing saved route ambient zones provide a relative brightness cue, normalized to the route's brightest ambient level. With neither cue the cab keeps its default appearance. No tunnel geometry is inferred and no ranges are invented. This is a simple cab-exposure approximation; it does not relight scenery or implement native day/night texture blending.

`audioEnvironment` carries ordered route-distance keyframes for reflection/motor/running gains and reflection delay/filter settings. A missing profile preserves the source mix. `ImportedTrain.playback.outputGain` is an explicit train setting. Any loop editing occurs offline and produces pinned saved audio.

Saved cab controls support calibrated rotations (optional clamping/piecewise detents), visibility, PBR indicator colours and camera-relative viewport framing. They contain finite supported simulation subjects rather than executable expressions. Source cabs, saved dimensional cabs and ordinary scenery share the same route renderer.
