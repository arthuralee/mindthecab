# Faithful F line visual pass

Arthur selected direction A and asked to prioritize the overall moving-cab feeling over tiny texture details. This content-only tooling retains source geometry and placement transforms, cab/camera, train handling and recordings. Following the later retirement requests, publication emits only the 12 retained remastered Local/Express variants; retired services and full authoring inputs remain private. Both announcement styles, starts, historical routing and R46 formations remain available.

Explicit authoring consumes saved generated source material files under `reference-content/remaster/candidates/f-faithful-v1/generated/` and the saved `nyc-departure-v1` architectural study. It never calls an image service. New authoring always uses a fresh candidate directory:

```sh
F_REMASTER_CANDIDATE=reference-content/remaster/candidates/f-faithful-new-base node --import tsx tools/f-remaster/author.ts --all
node --import tsx tools/f-remaster/recover.ts reference-content/remaster/candidates/f-faithful-new-base reference-content/remaster/candidates/f-faithful-new-recovered
node --import tsx tools/f-remaster/verify.ts reference-content/remaster/candidates/f-faithful-new-recovered
```

Authoring without `--all` selects one representative full service. Generated raw images, rejected outputs, actual prompts and source-study selection remain private. Code-authored tile, steel and rail surfaces are new material artwork; exact station names, mosaics, advertisements and operational signs are retained. Generated steel was rejected for framing/UV drift. Generated concrete/timber and a generic urban sky are saved images; resizing and timber orientation prepare bounded delivery sizes. The skyline replaces the existing mountain compatibility backdrop and is not a surveyed NYC panorama. Black/tunnel background events are retained.

The current full candidate is `reference-content/remaster/candidates/f-faithful-v6/`. It derives from saved v2 through `recover.ts`, which resolves explicit stale source paths, applies native zero-scale fallback to Lexington art, preserves baked source brightness, and authors the uncovered 24050–24075 m through-track block from supplied track pieces. Recovery consumes saved IR poses without changing operating geometry. Future deliberate authoring must apply this recovery stage; publishing consumes the already saved recovery mappings. Publishing copies its exact pinned saved outputs and source-bound mappings; it does not run authoring or generation:

```sh
node --import tsx tools/f-remaster/publish.ts stage reference-content/remaster/candidates/f-faithful-v6 reference-content/f-faithful-publication/fresh-review
```

Use the verifier API with a supplied root; the general `tools/content/verify.ts` CLI currently verifies its default `public` root. For a private stage:

```sh
node --import tsx --input-type=module -e 'import {verifyCanonicalContent} from "./tools/content/verify.ts"; console.log(verifyCanonicalContent("reference-content/f-faithful-publication/fresh-review/public"));'
```

Review the candidate through an isolated Vite preview using that public root. `publish.ts activate <work-root>` verifies it again, checks the live catalog and both F manifests immediately before activation, snapshots the previous catalog/remastered owner and replaces only that owner and catalog. A changed live snapshot requires fresh staging; never overwrite newer content with an old stage. Staged unaffected families are symlinks to live immutable owners. After activation the stage is partial; it is not a recoverable complete library.

Generic family aggregation preserves existing remastered variant IDs, pinned saved assets and explicit per-variant evidence. `pruneRetiredFOwner` removes retired records and unreachable files after assembly, after saved ground application and again at hosting staging. Source hash changes stop this publisher rather than silently rebasing art. A future deliberate source reimport must preserve these saved sibling identities and review conflicts. Full sources/candidates and the old 37-record package remain private; do not restore them as public owners.

Saved F publication reapplies the current guarded announcement candidate after ground assembly and before pruning. The current input is `reference-content/f-announcement-repair/saved-v3/`, with 150 explicit Automatic Local corrections authored in `content/f-automatic-announcement-corrections.json`. Preserve it alongside the saved art/ground inputs. Missing or changed correction inputs stop publication; hosting rejects older owners that would restore the erroneous Automatic Local bindings. This is an audio-binding correction using original recordings, not a runtime behavior or sound-generation step. Manual cases documented by the audit remain a separate unresolved content task.

Focused verification:

```sh
npx vitest run tests/f-remaster-geometry.test.ts tests/f-remaster-recovery.test.ts
npx tsc --noEmit --strict --skipLibCheck --target ES2022 --module ESNext --moduleResolution Bundler --lib ES2022,DOM tools/f-remaster/*.ts tests/f-remaster-geometry.test.ts tests/f-remaster-recovery.test.ts
```

Geometry tests verify original array retention, below-top placement, outward face winding and exclusion of non-rail/wide faces. The saved-candidate verifier checks hashes, dependency closure, unchanged original geometry prefixes and every new triangle's winding. Staging compares all operational fields and every placement, preserves every authored launch/train formation and checks that every service-stop vicinity contains a changed mesh. Review status remains pending user visual acceptance; successful export and verification do not approve artwork.

Feedback recovery tests cover native per-component scale fallback and preserving source baked tone without touching alpha or bindings. The candidate verifier locks every added pose to the saved source IR and checks recovered resource closure. Per-variant evidence distinguishes recovered source pieces from the authored switch-block continuation. See `docs/reports/f-line-track-recovery.md` for the seven-view review and scoped activation.

The optional `ground-preview.ts <saved-gravel-image> <fresh-preview-directory>` creates a private one-variant material study from the current live family. It preserves geometry/operations and never activates content. Arthur selected the first study, `reference-content/f-ground-preview/v1/`, for a modest rollout. The full route base remains faithful v6; the saved ground layer is `reference-content/remaster/candidates/f-ground-v2/`. See `docs/reports/f-line-ground-rollout.md` for coverage and review evidence.

Ground packaging consumes saved outputs, including the already selected tile:

```sh
node --import tsx tools/f-remaster/ground-family.ts stage reference-content/remaster/candidates/f-ground-v2 reference-content/f-ground-publication/fresh-stage
node --import tsx tools/f-remaster/ground-family.ts activate reference-content/f-ground-publication/fresh-stage
```

Activation verifies the full staged library, checks current F-owner/catalog hashes, backs up the prior F owner and replaces only that owner. The catalog is untouched. Future faithful F publication resolves the current saved ground layer from each retained variant's pinned `GROUND.json` source/candidate hash, then applies it to exactly the 12 retained variants. Missing, conflicting or changed evidence stops publication; it never falls back to an older layer. Root authoring approval/mappings need not ship with the playable package. `ground-family.ts author <fresh-candidate>` is an explicit separate source-bound operation and never generates an image. Avoid reauthoring the selected tile during packaging. Focused verification also includes `tests/f-remaster-ground.test.ts` and `tests/f-ground-retention.test.ts`.
