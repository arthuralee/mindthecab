# Island Line production replacement

23 November 2026. Arthur explicitly requested replacing production Island Line with
the accepted main-route remaster. The stable [Island Line launch](https://mindthecab.com/?service=island-line-full-remastered-a246-remastered)
now serves the saved nine-station Sheung Wan–Quarry Bay treatment, including baked
platform lighting, local reflection cubes, static passengers, detailed tunnels,
the cab brightness curve and the train-front spotlight. The library title is
“Island Line”; its description identifies it as a remastered BVE route.

This publishes the already accepted [main-route promotion](island-full-showcase.md#promotion-to-the-main-island-line).
It does not regenerate artwork, change operating data or replace the shared A246.
The authored route manifest remains
`b895dd50b5aa3749bb5c3becfb8c6637bd981aa490ebe049dbb04703475c62e8`.
The standard publisher applies the accepted FLAC delivery profile in a separate
tree; no geometry batching is selected for this owner.

## Published versions

| Item | Previous | Active |
| --- | --- | --- |
| Island route | `v-aff347c94dc68049c49d` | `v-74a9fa5ff8bb2775c56d` |
| A246 train | `v-85085a2afb0acea06a50` | unchanged |
| Worker | `aa9722e2-5cfd-4055-aac4-0a70a952605d` | `95240138-10c6-4e60-91c5-be3d9cd05462` |

The application was deployed first so the generic saved lighting, section
reflections and spotlight capabilities were available before content activation.
Its frozen artifact retains all 38 preceding non-index application resources.
All 71 released application files, including the new index and lazy chunks, pass
production HTTP SHA-256 checks. The existing PostHog build configuration is retained.

The scoped upload selected only
`--launch island-line-full-remastered-a246-remastered`. It verified all 552 package
objects, including Brotli sidecars, before conditionally switching the catalog at
05:50:07 UTC. The selected route/train delivery verifies 475 pinned files,
300,586,386 bytes. A246 produces exactly its existing immutable version. Unrelated
catalog entries, package pointers and the default launch are unchanged; production
still lists 20 route variants, five train configurations and 80 authored launches.

Catalog SHA-256 changed from
`474abd1b671726e8cc3d7526d5b71b2012709b55b994c00b97f685900a61b7b4` to
`c987cac8e4c7b88d57f174f92ca737611f27448749d26f0f8b13ac81e7e8b484`.
The reviewed previous catalog digest was supplied as a precondition; the final
catalog update also used its current ETag as a concurrency token.

## Verification and recovery

- Hosted build/typechecking and 55 focused lighting, remaster, retirement, label,
  metadata and hosting tests pass.
- Both fixture integrity/fixed-step driving tests and the committed fixture browser
  check pass; driving and tunnel screenshots were inspected. Evidence is
  `test-results/content-service-dg0pTB/`. The unrelated local Settings browser-test
  changes were preserved; the temporary committed-test launcher was removed.
- Production HTTP verifies the exact delivered manifest, service, geometry buffer,
  glTF, texture, saved reflection cube and FLAC recording.
- The in-app browser launches through the ordinary production library and Play
  dialog. A normal session reports running audio, empty runtime/audio errors and
  the active spotlight at intensity 240. Station navigation reaches Quarry Bay;
  its headlight follows the terminal track pose, with empty errors. This is a
  bounded navigation check, not a full timetable replay.
- The live Central inspector at 1360 m reaches Ready and renders the accepted
  illuminated platform, passengers and reflective door framing.
- A ten-second foreground Central sample at 1310×983 records 60.03 FPS,
  p95 18.8 ms, maximum 23.6 ms and 145 draw calls, with all scenery ready and no
  streaming work during the sample. This is a desktop static view, not mobile or
  full-route driving performance evidence.
- A live 25 m/s inspector scan from 1025 to 1363.8 m carries the headlight along
  the tunnel curve into Central. Both endpoints render Ready; console warning
  and error logs are empty. The private screenshots retain the fixed tunnel
  view and moving endpoint as well as Central's matching 1360 m view.

The exact delivered tree, frozen application, previous application resources,
before/after catalogs, conditional publication receipt, deployment log, HTTP hashes,
browser diagnostics and screenshots are retained privately under
`test-results/island-production-2026-11-23/`. Earlier immutable production packages
remain available. To revert content, reconcile the current catalog and conditionally
restore only Island's preceding pointer from `catalog-before.json`; do not overwrite
later unrelated publications. The preceding Worker version can separately restore
the previous application, with its retained assets. The local authoring library and
accepted source/candidate archives remain unchanged.
