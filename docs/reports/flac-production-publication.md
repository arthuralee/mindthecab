# FLAC production publication

Recorded 27 October 2026 after Arthur tested the complete isolated FLAC library and confirmed: “this is good to go. everything works”. `content/audio-delivery-review.json` records acceptance of `flac16-v1` and the reviewed build hash. This satisfies the requested local review before production.

Status: **live**, activated at 23:20:54 PDT on 27 October 2026 after all 8,389 objects passed complete SHA-256/byte-count readback. The final catalog SHA is `5c8a76214bf8a5a94d0ce0e89643e9ccc103d7102912c0a5e59646e0a238487a` (ETag `"821663a38c164cf1465489c2bb1f2d39"`). Authenticated R2 and public HTTP catalog bytes match the intended release exactly.

## Scope and size

Only the six families already live on `https://mindthecab.com/` are selected. Their original production manifests match the reviewed master inputs byte-for-byte. All 303 staged FLAC files match the reviewed delivery files; retained variant records, source identities and audio-delivery evidence also match. The only additional packaging change is regenerated F family summary metadata/build identity during its ordinary retirement pruning.

The release preserves 14 route choices, four train choices, all 74 launch links and the default `island-line-full-remastered-a246-remastered`. Comparing the complete live catalog by entry ID shows no field changes outside `packageVersions`. Unrelated local Piccadilly/Muni work is excluded. No application or Worker deployment is part of this release. Arthur considered stable asset URLs/incremental sync, then explicitly deferred that larger change to keep this release scoped to WAV → FLAC; no cache-layout redesign was implemented.

Audio totals **112,423,882 → 81,594,946 bytes**, saving **30,828,936 bytes / 27.4221%** across 303 files. This is the currently live subset, distinct from the larger local-library benchmark. The one-frame Taipei silence grows from 46 to 98 bytes; it still uses FLAC for the single-format contract. These are audio-byte savings, not total page-download savings.

| Owner | Previous production version | FLAC version |
| --- | --- | --- |
| routes/island-line-remastered | `v-a2b4bbd8307ac54af221` | `v-aff347c94dc68049c49d` |
| routes/route-1125d40684657d16 | `v-1044dc1b9907b6a82072` | `v-36e7050ac4097769090d` |
| routes/nyc-f-remastered | `v-e245e84b5478e4d8977c` | `v-2f4ce2bf38363703aad3` |
| trains/a246-remastered | `v-9c26ce06f5ed44b4550c` | `v-85085a2afb0acea06a50` |
| trains/trt-c341-remastered | `v-df32715e37497299b2e3` | `v-8f28a4361b5ecc8e171e` |
| trains/r46-remastered | `v-d1c69d9cb9cb9bfc5b68` | `v-3f988012473439244de8` |

## Publication safeguards and verification

The targeted publisher uses the frozen reviewed delivery root and all 74 remote launch IDs. Its final FLAC pass reports no additional audio or JSON transformation. Current F Automatic correction source hashes and station anchors pass the independent hosting guard. Original authoring masters, saved approval inputs and recovery archives remain intact.

The first dry run exposed a missing owner-level report dependency in family pruning. The generic pruner now retains `audioDelivery.reportUrl`, and canonical verification checks that pointer against owner pins. A regression verifies exact report bytes, retained pins and rejection of a missing pin. The fixed full dry run verifies six owners, 18 variants, 6,127 pinned files and 600,076,707 pinned bytes. Including manifests and metadata Brotli sidecars, publication comprises 8,389 objects / 624,501,198 bytes.

`--expected-catalog-sha256` binds the release to reviewed catalog SHA `69df119f657ae281c53f462927149fa122f65165dba57506f3a6a3fa1f1ddb09` before any remote write. The existing ETag conditional switch separately protects catalog changes during upload. Every immutable object is downloaded and checked against SHA-256 and byte count before activation. No old versions are deleted.

The existing production Worker serves the uploaded R2 `audio/flac` metadata correctly; a sampled complete FLAC GET, HEAD and 42-byte range request passed before activation, with no extra content encoding. HTTP checks verify all six owner manifests, every retained route service document, all four train/panel pairs and 11 sampled FLAC files against staged bytes. This includes all 12 F service variants.

After activation, normal hosted-player Chrome checks passed for Island/A246, Taipei/C341 and F/R46: ordinary service navigation, Start/Play gesture, completed scenery loading, running audio context, decoded buffers and one horn event. They loaded 36, 25 and 198 FLAC audio requests/buffers respectively, all with `audio/flac`, and reported zero page, HTTP, audio or scenery-delivery errors. Each session fetched the expected new route/train versions; no request interception, custom decoder or audio harness was used. Screenshots and complete reports are saved in `browser-smoke/`. This bounded headless check establishes loading/playback mechanics, not an additional human listening or whole-route driving acceptance. All test contexts/browser processes closed.

The first upload stopped after the 8,000-object progress checkpoint when a response body aborted during R46 readback. Authenticated catalog bytes and ETag were unchanged, proving no activation occurred. The R2 transport now retries interrupted response bodies at most three times with short backoff and a fresh GET/digest; SDK request retries alone end at response headers. Access failures, immutable mismatches and digest errors still stop publication. The resumed publisher reuses stored immutable objects and rechecks their complete bytes.

The publication fixes pass **25 tests in five focused files** and `npm run typecheck`, including interrupted-body recovery, clean digest restart and retry exhaustion. Full implementation, fixture, browser-engine decoding and previous regression evidence remain in [the implementation report](flac-audio-delivery.md). Engine decoding and Arthur's local listening acceptance are distinct from the final live smoke check; no real iPhone test is claimed.

Private evidence/recovery records: `reference-content/audio-delivery/publication-2026-10-27/`, including before/after catalogs, prior manifests, review comparison, fixed and original failed dry-run logs, audio size accounting, interrupted/successful upload logs, final publication log and HTTP checks. The successful stage is `/var/folders/gh/4zs886pd5n12tks5phn9s0700000gn/T/mtr-hosting-flac-mD4GLq/public`; the interrupted stage remains recorded in `interrupted-stage.json`. Old immutable versions remain available, and original authoring masters are unchanged. The user-review preview at port 4198 was stopped after acceptance; no one-off scripts or launchers were retained.
