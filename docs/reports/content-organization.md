# Canonical content organization

25 October 2026. This report records the organization and verification increment; the maintained [workflow contract](../content-workflow.md) governs future imports and remasters. It does not approve new art or unsupported source behavior.

## Scope and actual tree

The active browser content tree contains only:

```text
public/content/
  catalog.json
  routes/       # 5 self-contained route owners
  trains/       # 4 self-contained train/cab owners
```

Seven prepared launches select these nine packages. Route manifests own service geometry, scenery and route cues. Train manifests own handling, panel/cab data and train recordings. Original and remastered assets may be duplicated across owners; dependencies cannot escape their owner. Remastered owners include `REMASTER.md` with source identity, actual coverage, remaining original content, review status and next steps.

The catalog selects schema-1 route/train manifests. Normalized service/train/panel schemas and the browser simulation are retained; the loader combines owners and optional scenario overrides in memory. Split scenery and cab delivery metadata compose into the existing renderer contract. Currently registered dimensional remaster combinations supply both; arbitrary mixing is not newly supported. Legacy imported/remastered checkpoint links select canonical packages. Historical procedural art studies and appearance toggles remain dated evidence rather than active public assets.

Legacy combined content and authoring snapshots were archived under `reference-content/staging/public/content/`. Bulk converted intermediates are under `reference-content/converted/`, with private `converted:/` references. Neither directory is served as an alternative playable library.

## Build and publication

`build:content` prepares source content in staging. `build:library` builds curated staged inputs and publishes canonical owners/catalog. `build:remaster` consumes the saved Island candidate, stages delivery and automatically publishes its separate route/train owners. `publish:remaster` explicitly republishes a saved staged Island delivery; it is not a general creative remaster command. No normal packaging command invokes generation.

The bulk pipeline audits converted source and attempts the same canonical publication boundary. Pending unsupported-feature decisions and hard conversion faults prevent registration. The inventory exposes 45 primary routes and 14 train configurations as pending/not playable; no new bulk launch was approved or published by this increment. Reports explain impact, whether meaningful play is possible, and shared-core repair scope/cost. Recorded user decisions are required for acceptable limitations; invalid schedules, missing normalized content and unresolved required bindings require repair.

## Verification evidence

The integration owner reported these completed checks against the migrated files:

| Check | Result |
| --- | --- |
| `npm run verify:library` | Pass: 7 launches, 9 canonical packages; file pins, dependency closure and owner boundaries |
| `npm run bulk:verify` | Pass: 17,733 unchanged source files and 10,663 saved outputs |
| `npm test` | 43 files: 201 passed, 2 skipped, 203 total; archived-path asset checks skip, while actual canonical loader coverage passes for all 7 launches |
| `npm run build` | Pass after final UI changes: TypeScript and production bundle |
| Staged content verification | Pass: 151 file hashes, 121 assets, 420 placements |
| Staged remaster verification | Pass: 425 resources, 15 remastered chunks, 10 original chunks, 9 cab bindings |
| Focused session/library checks | Pass: 24 tests, including independent owner loading and split delivery composition |
| Actual canonical loader against disk | Pass: all 7 launches through `loadSessionContent` with file-backed fetch; route/train/scenario identities, nonempty geometry/stops, placement/marker/announcement bindings, asset dependency closure and file presence checked |
| Browser after legacy archive | Integration owner verified Island remaster startup and initial departure: power P2, brake B0, closed doors and observed speed 0.2. F remaster reached cab-ready with source R46 cab and scenery rendered, verified in a screenshot. No full-replay/listening claim |

The disk-backed loader check used a temporary Node/tsx harness outside the repository; all seven services had three stops, and the Island remaster composed its split delivery. No test data or generated assets were added to Git.

Full gameplay/listening acceptance is not established by package migration, startup checks or integrity tests. Browser driving evidence is recorded separately by the integration owner as available. Existing candidate approval status remains unchanged. The official skill validator could not start because both system and bundled Python runtimes lacked PyYAML; unchanged simple frontmatter constraints and documentation links were checked without installing dependencies.

Only code, schemas, tests, guidance and this report are versioned. Original/downloaded/generated assets, staged packages and evidence remain ignored; no content assets are committed.
