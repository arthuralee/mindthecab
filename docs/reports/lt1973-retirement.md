# Remastered-only Piccadilly 1973 Stock

25 October 2026. Arthur accepted the existing remastered cab ("it looks great") and requested that only the remastered 1973 Stock remain. `train-lt1973` and its original `lt1973` owner are removed from the live library. The sole player configuration is `train-lt1973-remastered` in the independent `lt1973-remastered` family.

All three stable service IDs remain unchanged:

- `bulk-route-271185886551b137-train-lt1973` — Arnos Grove Peak.
- `bulk-route-9b87780711d458fa-train-lt1973` — Arnos Grove standard.
- `bulk-route-a368af6e90c8a22e-train-lt1973` — Wood Green.

Their train owner and scenario train identity now select the remaster. Timetables, stopping patterns, geometry, source signals and recordings remain unchanged, including the recovered Knightsbridge arrival binding in each launch's stop override. Formerly derived `compatible:<route-id>:train-lt1973-remastered` links resolve to the retained launches.

`tools/content/trainRetirements.ts` records the explicit user decision, requires declared source compatibility and applies the retirement during normal family publication. `retire-trains.ts` checks source/replacement handling and route operations before activation, verifies staged closure against the current library, and compares every live catalog/owner-manifest hash before changing the catalog and moving the retired owner. The tool now records the applicable family's evidence and archive prefix instead of hardcoded A246 metadata. Re-running it reports `alreadyRetired`.

The original package, preceding catalog, hashes and activation report are private under `reference-content/train-retirements/lt1973-FmndnU/`. This is a partial recovery archive, not a runnable complete library. The preceding remastered package is separately retained under `reference-content/train-retirements/lt1973-acceptance-KlY9I1/previous-lt1973-remastered/`. No asset binaries are committed or regenerated.

The remastered owner now pins `approval.json`, accepting candidate SHA-256 `eabcacefc8c5c3d42b28031cbe73a46fc8e0f36fc70eb3bc3f2ceb8df93041bb` and artwork SHA-256 `62fa9f97de3c9946850c6712116d290dcefca2424da111bbdf02a1b6e8e05a53`. Family and variant `REMASTER.md` record acceptance; historical pending-review statements remain historical provenance. Variant import-report links now point to the remastered owner's existing copies rather than the retired source owner. All train/panel/art/audio bytes were preserved during this metadata update.

`tools/lt1973-remaster/publish.ts` can read the archived original package and catalog when the source is retired. It builds against the current live catalog without reinserting the original. It retains acceptance only when pinned approval matches the entire exact saved candidate; a changed candidate remains awaiting review. A private repackaging check verified three retained pairings, a self-contained train closure and no original catalog entry, without activating newly built content.

Browser evidence is in `reference-content/evidence/lt1973-retirement/browser.json`, with library/cab screenshots. Chrome confirmed one remastered train option, all three original service links and playable starts, a formerly derived compatible link, retained announcement bindings, no audio/page errors, and no requests to `/content/trains/lt1973/`. This is a selection/start check, not a repeated full-line driving or listening review. Source ATS/rain/wiper and other previously recorded limitations remain.

Canonical verification after retirement covers 256 launches, 14 families, 70 variants and 10,263 pinned files. Every route and other train-owner manifest is unchanged by the retirement itself. All 34 focused retirement, remaster publishing, family packaging, catalog/loader and announcement tests pass, as do TypeScript validation and the production build.
