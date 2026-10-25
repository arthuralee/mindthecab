# Content workflow contract

Agreed 25 October 2026. This is the maintained workflow authority. Milestone reports and legacy comparison checkpoints remain evidence of their dated builds; they do not override this contract.

## Original playable content

BVE source → deterministic offline import and validation → saved standard playable package → the content library → browser play. Source inspection and conversion are explicit content operations. Ordinary application builds and package assembly consume saved inputs and never invoke creative generation.

Import a route's full declared extent unless the user selects a shorter service. Preserve its normalized geometry, placement identities, train handling, cab and available recordings. Assign stable route, train and service identities; record source hashes, adapter versions, options, dependencies and compatibility decisions. Determinism applies to fixed inputs and tools, with exporter limitations stated explicitly.

The expected import outcome is a package the existing library and runtime can load. An asset conversion inventory or normalized intermediate JSON alone is not a playable route. Automatically register successfully validated playable packages in the same library; do not require a second bespoke runtime or manual game-code entry per route. Registration does not establish release quality or visual/listening approval.

## Unsupported features and user decisions

Surface each newly encountered unsupported feature before choosing a substitute or omission. Explain its source location, visible or operational effect, whether the route can run meaningfully without it, and the scope/cost of implementing shared core support. Distinguish a required blocker from a usable but limited experience. The user chooses core support, an explicit acceptable limitation/substitution, or deferral. Record the decision in import/package compatibility evidence and expose consequential limitations in the library. Do not silently degrade content or infer approval from an existing unrelated exception.

Previously agreed limitations may be reused within their recorded scope. A successful mesh/audio conversion does not demonstrate correct operations, plugin behavior, cab fidelity or a complete service. Keep unreviewed decisions and unresolved blockers visible; neither can become an approved package through a green integrity check.

## Remastered content

A remastering agent begins with a playable original package, source provenance and references. It creates and reviews candidate route/train assets in the running game, then saves the actual outputs, mappings, hashes, evidence and approval status. Prompts and recipes describe provenance; saved reviewed files are authoritative.

Publish the result as a separate route and, when changed, a separate train/cab identity using the same standard package contracts and the same content library. Retain the playable original. Reuse the existing train identity when its cab, handling and sound are unchanged. Partial remasters include the unchanged continuation and declare their actual coverage. A new remaster must not depend on an appearance toggle or a special game entry point. Matching-view comparisons use separately selected original and remastered services; older toggles remain historical review tools.

Include `REMASTER.md` in each remastered route/train package: source identity, changes and actual coverage, unchanged remaining content, approval/review status, known limitations, evidence and next steps.

Package assembly mechanically consumes saved assets and explicit source-bound mappings. Changed, missing or ambiguous targets require a conflict report; reimport must not erase creative work. Preview packaging may retain a pending review status, but never promotes it to approved. Integrity, browser operation, visual review and listening acceptance are separate evidence.

## Implemented paths and remaining work

The canonical library is `/content/catalog.json`. Route owners live at `public/content/routes/<route-id>/`; train owners live at `public/content/trains/<train-id>/`. Each is self-contained: route scenery and route audio stay with the route; cab resources and train audio stay with the train. Duplicating original/remastered dependencies across owners is allowed. No owner may reference another owner's assets. Catalog launches select both `routeManifestUrl` and `trainManifestUrl`, with an optional scenario override for an explicitly prepared pairing.

Owner manifests use schema 1 and `kind: route` / `kind: train`; normalized service data remains schema 2, train/panel schema 1, with standard glTF, textures and browser audio. The loader verifies file hashes and owner URL boundaries, combines route/train assets and scenario selection in memory, and composes optional split route/cab delivery metadata for the existing renderer. The old combined `ContentManifest` is a compatibility/composition contract, not the canonical disk layout. See [the format](content-format.md) and `src/client/sessionContent.ts`.

Only currently prepared combinations are registered. The current dimensional remaster renderer requires both route scenery delivery and selected train cab delivery; this is an explicit runtime pairing restriction, not permission for cross-owner asset references. Broader mixing needs a separately decided shared-runtime feature. Legacy imported/remastered checkpoint URLs redirect to canonical prepared packages after migration; historical appearance switches are not new package contracts.

`npm run build:library` and `npm run verify:library` currently build/verify curated combinations. The `bulk:convert` pipeline converts and audits source content, then attempts standard library publication. Its `reference-content/converted/` route/train records use a private `converted:/` URI namespace and are nonplayable intermediates; successful publication produces standard library packages, while unresolved compatibility decisions produce a pending report. `bulk:verify` audits the saved intermediate inventory and does not itself establish playability. The intermediate `routes/` and `trains/` directories are not separate runtime discovery directories.

The existing Island remaster exporter/builder and NYC saved replacement mappings demonstrate saved-asset authoring and separate library packages; they are not yet a general command that remasters arbitrary imported content. Existing baseline packages eagerly load scenery; optional schema-3 delivery manifests support the saved Island chunked delivery. Shared package schemas do not mean all packages stream or meet release performance budgets.

`npm run bulk:publish -- --check` (also `--dry-run`) inspects the publication decision gate; `--decisions <JSON path>` supplies explicit recorded limitation decisions. The JSON is an array of records with `featureId`, `scopeSha256`, `decision: "accept-limitation"`, `reason` and `userEvidence`. Copy the exact feature and scope identifiers from the report and record the actual user authorization. Source/converter/result/provenance changes invalidate a mismatched scope; an old decision cannot silently approve a new conversion.

Pending unsupported-feature decisions prevent launch registration. Missing normalized content, invalid timetables/geometry and unresolved required bindings need repair and cannot be accepted away. A supported package passes the required semantics; an experimental package may carry explicitly accepted limitations, disclosed in its compatibility notes. Neither classification substitutes for release or presentation acceptance.

`bulk:convert` exits 0 when publication is ready, 2 for pending compatibility decisions, and 1 for audit failure. The publication report is `reference-content/bulk-conversion/publish-report.json`; conversion also saves `reference-content/bulk-conversion/publication.json`. Inspection retains the report without publishing launches. Publication reconciles the blocked bulk inventory and revokes stale bulk launches while preserving curated entries. Check/dry-run writes the report without changing playable files or the catalog. The current downloaded conversions remain pending and have published no new bulk launches; the commands do not imply every downloaded route is playable.

`build:remaster` packages the saved Island candidate in private staging and automatically publishes its independent canonical route/train packages. `publish:remaster` explicitly republishes an existing staged delivery without recreating art. These are bounded Island integration commands, not arbitrary-route creative authoring. Verify command availability and current report results on the checkout in use. No reimport, native reference execution or creative generation is implied by documenting or inspecting this workflow.

The active `public/content/` tree now contains only `catalog.json`, `routes/` and `trains/`. Legacy combined builds and authoring checkpoints are archived in `reference-content/staging/public/content/`. See [the organization verification report](reports/content-organization.md).

## Authorized mechanical recovery (25 October 2026)

The user authorized best-effort conversion of optional resources across the downloaded library: preserve mesh geometry with neutral materials when textures are missing or malformed; omit missing decorative objects and isolated invalid faces; mute only missing or malformed sound roles; retain valid cab instruments and use the generic cab when required artwork cannot bind. Native DLLs are never executed: basic driving uses the existing training safety system and reports ATS/plugin behavior as unimplemented, except explicitly supported core signal rules. These categories reuse this authorization without individual per-file decisions. New operational features, invalid physics, critical geometry, unknown signal semantics and rejected operational source expressions still need repair or an explicit user decision.

Each published owner includes `IMPORT-REPORT.md` and `IMPORT-REPORT.json` containing source identity, recovery records and future remaster work. These reports do not overwrite `REMASTER.md`. Full source diagnostics remain in the conversion inventory; normal packaging never generates replacement art or recordings. Owner files are exported once and shared pairings reuse their manifests; verification hashes each saved input once per publication.
