# Piccadilly fidelity production release — 25 November 2026

Arthur accepted the restored detail with “looks great. upload to prod”. The reviewed **Piccadilly Line · Lighting showcase** is now available on [mindthecab.com](https://mindthecab.com/?service=bulk-route-271185886551b137-train-lt1973-route-remastered-fidelity-pilot), including all three retained services and 20 underground station sections. It is added alongside the six preceding Piccadilly choices; this release does not promote the sibling over the main family. The accepted 1973 Stock pairing, recordings and operating data are unchanged.

## Released bytes and scope

| Item | Released identity |
| --- | --- |
| Worker | `b3449237-7f75-406b-b692-4f98b0406865` |
| Previous Worker | `328ecbc9-67c7-4bc1-a98c-5abe4dff4abc` |
| Route family / version | `piccadilly-line-fidelity-pilot` / `v-a4e2d5e8f7e1a19a735b` |
| Retained train / version | `lt1973-remastered` / `v-27ad739c0c4165694c8b` |
| Catalog SHA-256 | `6cc23916dbbbe6ee1873b42c4fa498c86c55d8cf9a1c8c2c8db5bd6d73587636` |
| Previous catalog SHA-256 | `1d6e905b04a4b99b4b8deb15e82d6d832ccebeb7a92efea9a2d1488de8f03701` |

The final catalog contains **83 launches, 23 route choices and five train choices**, adding exactly three launches. All preceding 80 launch records, package versions and the default remain exact. Island, F, Taipei and existing Piccadilly choices remain available. The three selected launch IDs end in `-fidelity-pilot` and retain their previous local identities:

- `bulk-route-271185886551b137-train-lt1973-route-remastered-fidelity-pilot`
- `bulk-route-9b87780711d458fa-train-lt1973-route-remastered-fidelity-pilot`
- `bulk-route-a368af6e90c8a22e-train-lt1973-route-remastered-fidelity-pilot`

The compatible application was deployed first. It includes generic separate saved irradiance support (`5c01a44`) and scanner service bounds (`65e706b`). Its frozen release retains all 131 preceding lazy resources so open sessions can finish loading. All 162 serving files match their frozen hashes over production HTTP. No new application source change was needed in this publication work area.

## Acceptance and publication

The accepted appearance is saved candidate `piccadilly-irradiance-full-v1`, manifest `3848ce8d240b2a05684c9fcb68677646423e404d84740122438322a40d1283d7`. The reusable `tools/remaster/review-route.ts` records explicit acceptance against that exact manifest, verifies every source pin, preserves runtime bytes and archives earlier approval pointers. It produces saved `piccadilly-irradiance-release-v1`, manifest `35e1812e34b4cc8ad61ee116355292d0414ab6431ed5eb654c748eb644c5b69e`, using [the explicit release review](../../content/piccadilly-fidelity-review.json). Earlier pending-review notes remain historical evidence.

Normal sibling staging/activation installs the acceptance metadata locally, with catalog bytes unchanged at `f681146b0c130fc64183ea43f3e0855fa37715c27096b3db9989f4d9577cdd48`. Verification covers 238 local launches, 40 owners, 124 variants and 40,484 pins. The generic activation receipt still says `active-awaiting-user-visual-review`; the pinned release approval supersedes that generic staging label. This activation changes no runtime service/asset bytes.

The scoped publisher selected only the three showcase launches and used the current remote catalog SHA as a guard. Standard `flac16-v1` delivery retains the already accepted audio selection. Existing PCC announcement acceptance/reuse evidence was independently checked for all three variants; no new independent licence clearance or listening review is inferred. Rocketbox's MIT licence and source provenance remain included. The user photograph is retained privately as reference; its pixels are not published.

All **2,395 immutable objects** (558,918,848 bytes including Brotli sidecars) passed readback before the conditional catalog switch. Delivered package verification covers three launches, two owners, four variants and 1,744 pins. Public HTTP, authenticated R2 and the expected merged catalog agree byte for byte. An additional 59 production HTTP checks cover all 25 station meshes, all 20 reflection cubes, service/package documents, selected material/lighting images, Green Park audio, licence and release approval. No unrelated package was uploaded or deleted.

## Verification and limits

Hosted build, application typecheck, explicit publication-tool typecheck and 16 focused tests across five files pass. Tests cover metadata-only acceptance, stale/corrupt candidate rejection, hosting merge/publication, Worker delivery and retained announcement evidence. The earlier real WebGL, fixture and performance evidence remains in [the detail repair report](piccadilly-texture-resolution.md); those local measurements are not relabeled as production performance.

The production in-app library shows all three showcase services with 1973 Stock. Normal Play reaches ready delivery, running audio and advancing simulation. The first pause-menu Green Park jump remained on “Loading station…” without console errors and required reload; repeating Play → pause → Stations succeeds, with ready delivery, zero pending/failures, 41 active irradiance materials, running audio and empty runtime/audio errors. The intermittent station-resume caveat is retained and not claimed fixed by this visual release. Departure reaches 74,584.09 m at 12.96 m/s, P2/B0, doors closed, ready scenery and running audio; emergency braking stops at 74,690.42 m with zero speed and empty errors. Captured browser warning/error logs are empty. This is bounded desktop playback verification, not a full-service listening or mobile/WebGPU acceptance run.

Publication evidence, immutable delivery copy, exact catalogs, logs and frozen app are retained under `reference-content/piccadilly-production-2026-11-25/`. Browser/check evidence is under `test-results/piccadilly-production-2026-11-25/`. No one-off task scripts or owned preview servers were created for this release. The unrelated working-tree Settings browser-test edit remains untouched.

## Recovery

Keep old and new immutable objects. The private release directory contains `catalog-before.json`, exact `catalog-after.json`, expected merge, publish log, delivery copy and app hashes. To withdraw this release, merge removal of only the three new launches and unused new family/version into the then-current catalog, with a conditional write; do not blindly restore an old whole catalog over intervening publications. The previous Worker version is recorded above. Coordinate content withdrawal before rolling back application support for separate irradiance, and retain the resource graph needed by open sessions. No rollback was performed.

## Player naming correction — 28 November 2026

Arthur correctly challenged “Lighting showcase” as an internal development label exposed to players. It is the complete retained route, not a lighting demo. The three reviewed service rows now have the family title **Piccadilly Line** locally and in production, with the usual “Remastered BVE route” metadata below the service details. Authoritative `content/library-metadata.json` pins these labels, and the full-route authoring plan no longer appends the showcase suffix or calls the release a showcase in its description. Historical saved packages/reviews retain their original names as provenance.

The scoped existing metadata publisher changes only three production group labels. Production launch titles were already clean, so the initial preflight expecting three launch-title changes failed before any write; inspection confirmed that state and the corrected preflight requires zero launch-title changes. Every route/train identity, package version, launch, order and default remains exact; there is no application deployment or asset upload. Final production catalog SHA is `c1584c3ae5ff7ae6e5edc49aa4d6532862404c15fa4432cecc540c01fbb2c169`, verified against public HTTP. Local publication additionally removes the suffix from its three launch titles and verifies all 238 launches, 40 owners, 124 variants and 40,484 pins without changing owners.

Eight existing metadata/group tests pass. The production in-app library confirms the corrected family label and all three services. Older original/material-remaster offerings remain a separate six-service group: this naming correction does not retire or consolidate versions. Their two groups consequently share the clean route name; a future canonical promotion needs an explicit retained-offering decision rather than silently removing services. Evidence/recovery catalogs are in `reference-content/piccadilly-naming-2026-11-28/`; the screenshot is `test-results/piccadilly-naming-2026-11-28/production-library.jpg`. No preview servers or one-off scripts were created. The unrelated Settings test edit is preserved.

## Retired comparison offerings — 28 November 2026

Arthur subsequently authorized removing the older versions: “yea lets get rid of them. i still see two versions in prod”. The six original/earlier-material-remaster services are now absent from both catalogs. The accepted three-service family is the sole **Piccadilly Line** group. Its route IDs, launch links, services, train, assets and package version `v-a4e2d5e8f7e1a19a735b` remain exact; no asset promotion/rebake or new application release was needed. Old service links are retired rather than redirected to a different service without an explicit alias contract.

Production catalog SHA is `a71f2e479982b826d9849b2fe4b1e4c8b32aaefae568270685ee8a8fa31ae96b`, verified by authenticated R2 readback and exact public HTTP bytes. It contains **77 launches, 17 route records and five trains**. Only six route records, their six launches and the two unused route-family version pointers were removed. Every retained row, train, version pointer and the existing Island default remains exact. The in-app production library visibly contains one Piccadilly card and all three accepted service options.

Local catalog SHA is `af3b50459792620add6c365262a27c29a45e94fb973dd1520bc6991e0bbec96a`; canonical verification covers 232 launches, 38 owners, 118 variants, 38,219 pins and 5,008,765,091 bytes. Both retired master owners were copied to a private archive and every saved pin/manifest verified. Unlisted local masters remain available for source-bound authoring; saved plans and historical reviews are not deleted. Hosted immutable objects remain available to existing sessions and recovery tooling; this operation withdraws listings and performs no object deletion.

`tools/content/piccadillyRouteSelection.ts` records the exact six retired and three retained IDs plus user authorization. Source-only authoring libraries remain intact, partial accepted replacement sets fail, and unfamiliar members of retired families require review. The existing family-assembly retirement hook and hosting selection/merge enforce the rule so stale uploads cannot restore the comparison offerings. The hosting version merge uses the post-retirement pointers rather than restoring removed keys from the old catalog. Reusable `tools/content/retire-routes.ts` archives local masters, verifies the retained library, saves before/after catalogs, guards local state and uses conditional remote writes with exact readback. It changes no retained asset bytes.

Twenty-six focused tests across six files and explicit offline-tool typechecking pass. No renderer/physics/audio source changed; the earlier playback evidence still describes the exact retained release. No preview server or one-off script was created, and unrelated Settings test edits remain untouched. Evidence/recovery is under `reference-content/route-retirements/piccadilly-2026-11-28/`; `local/original-public/` is a scoped two-owner archive, with `local/catalog-before.json` separately recording the previous full catalog, not a standalone playable library. Production recovery catalogs/version pointers are under `production/`. Browser proof: `test-results/piccadilly-retirement-2026-11-28/production-library.jpg`. A future rollback must merge only the authorized retired rows/pointers into the then-current catalog rather than overwrite intervening publications.
