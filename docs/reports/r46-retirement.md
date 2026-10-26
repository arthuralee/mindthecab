# Remastered-only R46 trains

26 October 2026. Arthur requested deletion of the unremastered R46 trains. The player library now retains only `train-r46-2014-4-car-remastered` and `train-r46-2014-8-car-remastered`, both in the independent `r46-remastered` family. The original `train-r46-2014-4-car` and `train-r46-2014-8-car` choices and their `r46` package owner are retired.

All 218 authored R46 launch IDs retain their URLs and select the matching remastered length. They cover the same 74 distinct route/formation pairs, including the original and remastered F route checkpoints. Both formation lengths remain available wherever they were previously compatible. All 256 library launch IDs and the default are preserved. Route owners, service stops, announcement overrides, signals, geometry and unrelated train owners are unchanged. The retirement tool compares each source formation's handling with its replacement and each changed launch's route operations before activation.

The original owner, preceding catalog, source snapshot and activation report are privately retained under `reference-content/train-retirements/r46-YZP3zB/`. This is a partial recovery archive, not a complete playable library. The remastered owner is byte-for-byte unchanged, retaining build `b21b53107dc03ab8eb22d25a`, its source recordings and existing photographic cab. No artwork, sound, runtime or schema changes were made. Retirement records the user's selection preference and does not invent a new visual or listening review; the saved candidate review status remains intact.

`tools/content/trainRetirements.ts` first consolidates historical duplicate configuration IDs, then retires each length into its declared remaster. Source-only imports remain usable until their replacements are present. Family publication applies the same policy. `retire-trains.ts` refuses to archive an owner if any configuration in that family remains advertised, validates compatible links by their selected route/train pair (several legacy URLs can share a pair), and checks live catalog/owner hashes immediately before activation. Re-running reports `alreadyRetired`.

`tools/r46-remaster/photo.ts` can now read the archived original and source catalog while reconciling against the current live catalog. A private staging run after retirement reproduced the exact existing remastered build and live catalog, preserved all 218 links / 74 distinct pairs, passed canonical verification and did not restore original choices. Saved artwork/source hash locks and unchanged-source-pixel checks remain enforced. The historical rejected dimensional-cab publisher still requires its original source package explicitly; it is not the current photographic publisher.

Browser evidence is under `reference-content/evidence/r46-retirement/`. Chrome checked all 38 F route selectors for unique, remastered-only length choices, loaded and started both lengths through legacy and compatible links, and loaded and started the two curated original/remastered-route service URLs. There were no page errors, audio load errors or requests to `/content/trains/r46/`. This is a selection/load/start regression, not a repeated full-route visual or listening review.

Canonical staging verification covers 256 launches, 13 families, 63 saved variants and 9,720 pinned files. All 66 focused retirement, R46, compatibility, library-selection and family-packaging tests pass, including loading every canonical catalog pairing through the real session loader and the existing representative full F headless operational replay. Production build and TypeScript validation pass. A final snapshot comparison confirms every remaining owner manifest, including the R46 remaster, retains its exact pre-retirement hash.

Reproduce the relevant checks with:

```sh
node --import tsx tools/content/retire-trains.ts
node --import tsx tools/r46-remaster/photo.ts
BASE_URL=http://127.0.0.1:4194 node tests/browser/r46-configurations.mjs
npx vitest run tests/train-retirement.test.ts tests/r46-configurations.test.ts tests/r46-photo.test.ts tests/r46-remaster.test.ts tests/train-compatibility.test.ts tests/library-groups.test.ts tests/content-families.test.ts tests/library.test.ts
npm run build
```

The photographic publisher command stages privately; it does not activate or generate artwork. Restore the private saved candidate/archive if those ignored inputs are unavailable.
