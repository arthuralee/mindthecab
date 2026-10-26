# R46 configuration cleanup

Arthur requested keeping only the distinct 4-car and 8-car configurations on 25 October 2026. The published library now offers `R46 · 4 cars` and `R46 · 8 cars` for each existing cab edition. Remastered cabs retain the normal `[Remastered]` marker and their existing review status.

The retained original IDs are `train-r46-2014-4-car` and `train-r46-2014-8-car`; their remastered counterparts retain the `-remastered` suffix. Each folder's embedded `56c7cfd45c` configuration maps to the 4-car identity and `f077817f46` maps to the 8-car identity. The curated `r46` checkpoint also has equivalent saved operating, panel and sound data and maps to the 8-car identity. The same consolidation applies within the remastered cab edition.

`tools/content/consolidate-r46.ts` compared all ten removed catalog entries with their retained equivalents, resolving asset IDs before comparing train data, panels and dimensional cab controls/resources. Only train identity/name and import diagnostics are excluded from operating comparisons. Both lengths retain their different physics, formation, sound tables and viewpoints. This publication changes only the catalog; all route and train owner manifests and asset bytes remain intact as saved recovery inputs.

Every authored and inherited route/train pairing was compared before activation. All 256 existing authored launch IDs and the default remain valid; scenario train references now select the retained equivalent. Multiple legacy service links may therefore reference one configuration. The library lists each route/train pair once while preserving those links and the current service selection.

`tools/content/r46Configurations.ts` applies the policy through the existing train publication policy, so later family or bulk publication retains it. The R46 saved-candidate publisher accepts the consolidated source inventory without generating new assets or restoring duplicate choices. A mechanical overlay check produced the two retained remastered configurations with 74 inherited pairings. Source import inventories and saved mappings remain provenance, rather than extra player choices.

Local activation evidence is under `reference-content/r46-consolidation/publication-Ah1CD3/`, including the before/after catalogs and verification report. The staged verification covered 256 authored launches, 15 owners, 76 saved variants and 10,376 pinned files. Saved owner variants outnumber advertised choices because the existing owners were deliberately left byte-for-byte intact. Browser evidence in `reference-content/evidence/r46-consolidation/` checks all 38 F route selectors for unique labels and preserved pairing counts, then loads and starts both lengths with original and remastered cabs. This is a selection/load/start regression, not a new visual, listening or full-route acceptance review.

Validation: all 458 tests across 90 files passed, including the focused consolidation and saved-candidate publication regressions. Typechecking and the production build passed. The browser regression reported no page errors.

Reproduce with:

```sh
node --import tsx tools/content/consolidate-r46.ts          # verify/stage only
node --import tsx tools/content/consolidate-r46.ts --activate
npx vitest run tests/r46-configurations.test.ts tests/r46-remaster.test.ts tests/library-groups.test.ts tests/train-retirement.test.ts
BASE_URL=http://127.0.0.1:4191 node tests/browser/r46-configurations.mjs
```

The scoped activation compares the live catalog and every owner manifest against its starting snapshot immediately before replacing the catalog. A mismatch stops publication for reconciliation. Unrelated concurrent F announcement files were not included in this work area's commit.
