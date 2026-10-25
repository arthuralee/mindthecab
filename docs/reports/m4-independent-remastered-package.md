# Independent remastered library route and train

Historical packaging handoff: the default saved delivery is now the [source-faithful complete three-stop candidate](island-complete-remaster.md), covering 200–2350 m. The resource counts, IDs and partial 390–870 m coverage below describe the earlier M3 snapshot.

The library now defaults to `island-line-remastered-a246-remastered`, a separate route (`island-line-remastered`) and train (`a246-remastered`). It has its own schema2 outer manifest at `/content/library/island-line-remastered-a246-remastered/manifest.json`. No launch appearance field is used. Only this curated remastered route/train pair is offered initially; the four original service/train combinations remain available with unchanged build IDs.

`tools/library/remastered.ts` mechanically copies the existing published saved M3 snapshot `4ec6c3a5e05b4aa4593461dc`. It verifies every input resource's SHA256 and byte count and refuses missing logical dependencies. No export, generation, source download mutation or saved-candidate mutation occurs. The packaged approval record remains intact in meaning: source study approved; exported candidate status `awaiting-runtime-and-user-review`. Packaging and hash verification do not approve the candidate's appearance or sound.

The copied delivery includes 195 logical resources, deduplicated to 190 physical resource files plus its delivery manifest. Cab, textures, buffers, announcements, train recordings, metadata, original fallback chunks and original source assets all live in the new package namespace. Operational service/scenario, route and train IDs are rewritten; asset source hashes and source paths retain original provenance. Absolute runtime URLs and glTF references resolve entirely within the new namespace. Transformed resource hashes and byte counts are recomputed, including source mesh byte totals. Delivery metadata is pinned by outer `presentation.deliveryManifestUrl` and every delivery resource is pinned in outer `files`.

Each version directory is derived from the saved delivery manifest bytes, selected launch ID and packager source SHA256. The existing immutable publisher retains old versions and refuses to overwrite differing bytes. Only the outer manifest pointer changes, so active streamed sessions can continue using their pinned old version. A version-local copy of the outer manifest is retained by that publisher. Normal verification checks the selected current version without rejecting retained prior versions. The OpenBVE reference commit is read from the original source manifest only after confirming its build ID matches the saved delivery's source-build provenance.

Remastered scenery covers 390–870m, with platform end at 520m; original scenery continues beyond 870m through Central and Admiralty. The dimensional cab remains throughout. The route is a partial remaster and the catalog states that explicitly. Dynamics and audio remain A246 source-derived compatibility data; the authored 15/20s dwells, schedule and training safety remain unchanged.

Verification commands:

- `npm run build:library` — builds the original four packages and independent saved remaster, then writes the catalog.
- `npm run verify:library` — verifies original content plus independent identities, all resource hashes, pinned delivery metadata, glTF dependencies, original continuation and namespace confinement.
- `npm test` — 130 tests across 29 files passed at packaging handoff, including synthetic input-tamper rejection, deterministic repeat, source approval preservation, independent IDs and old-version retention.
- `npm run typecheck` — passed.
- `node --import tsx tools/library/replay.ts --save` — all five launches complete all three stops using public controls and normal physics. Independent remaster matches original Island/A246 at 235s and 2271.941940768623m. Results are saved in `m4-library-replay.json`.

Independent outer build ID at handoff: `7edda7fa65019fa63d40`; delivery build ID `c29366dd0657d573abf0c4d4`; version directory `b5cc78a46084b19442338aa8`. Original build IDs remain Island/A246 `2b6ba42ef1adc6ecd9f1`, Island/A279 `875a7e845953a97fbf47`, Tsuen/A246 `75eccf4f25e788bd62ff`, Tsuen/A279 `a8b458b83f1c87f78d56`.

Fresh content setup requires original content first, then the intended saved remaster candidate, then the library: `npm run build:content`, `npm run build:remaster` with the intended saved candidate selection, and `npm run build:library`. Missing saved delivery fails with that actionable sequence rather than silently falling back or generating new assets. The separate runtime integration review covers actual browser rendering, audio and streaming; packaging tests establish integrity and operational equivalence.
