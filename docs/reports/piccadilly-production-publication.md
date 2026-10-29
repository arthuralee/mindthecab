# Piccadilly production publication

The later [dwell-order correction](piccadilly-dwell-order.md) supersedes the two route-package versions below. This report retains the first Piccadilly production release and its recovery evidence.

All six Piccadilly services are published on [Mind The Cab](https://mindthecab.com/): the existing Arnos Grove Peak, Arnos Grove and Wood Green services in both original and remastered route editions, using the accepted remastered 1973 Stock train and the new card announcement layer. Activation completed on 28 October 2026 at 09:32:43 PDT. This is a content release; the application and Worker were not redeployed.

## Published versions and scope

| Owner | Immutable production version |
| --- | --- |
| `piccadilly-line` | `v-420bfc7cb17a0dd7d362` |
| `piccadilly-line-remastered` | `v-f07b34d4040f09410647` |
| `lt1973-remastered` | `v-27ad739c0c4165694c8b` |

The targeted publisher added three package owners, six route variants, one train variant and six launch links. The live catalog now contains 20 routes, five trains and 80 authored launches. All 74 previous launch records, previous route/train records, six existing package versions and the Island default remain exact. No unrelated local content was published and no old package prefix was deleted.

Catalog SHA-256 changed from `623f65bb0e4280ae4e3f812fa4f5efdd8cc51e80d361f16fe5de5a62333116c4` to `33e4d3ac037b2d4a1b86c8cf63fe503e867b9c9a56e5806be745fb429e36f4cb`. The publisher required the former digest before uploading and performed an ETag-conditional catalog replacement after verification. Existing games retain their loaded version mapping; reload the library to see Piccadilly.

## Acceptance and recording reuse decision

After the [local implementation and in-game sample](piccadilly-card-announcements.md), Arthur requested: “awesome. can we upload the piccadilly line? i think the rights are fine, our site so far is public and free”. `content/piccadilly-card-review.json` binds that acceptance and release decision to saved candidate SHA-256 `3f86ee510a88c05f3c394ba28a67551ff030fc819139e97a81d798b9555482a7`.

The recorded reuse status is **unverified-user-approved**. No explicit recording reuse licence was found in the upstream repository; its LGPL notices concern the decoder. The release follows Arthur's explicit instruction without recording independent rights clearance or an exemption for free access. [GitHub's licensing documentation](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository) distinguishes public viewing/forking from licensed redistribution. Earlier immutable candidate notes describe the initial pending review gate, before this subsequent release decision. The gate now permits either resolved reuse evidence or an explicit documented human release decision, while rejecting missing evidence, pending acceptance and stale candidates.

## Verification and recovery

The dry-run delivery's three manifests exactly match the independently reviewed `review-flac-v3/` packages. Normal `flac16-v1` delivery supplies all 216 audio files. The selected library verifies six launches, three owners, seven variants and 2,243 pinned files. All 2,919 uploaded objects, including Brotli sidecars, passed remote SHA-256 and size readback before the catalog switch; their total object bytes are 131,044,382.

After activation, authenticated R2 and public HTTP catalog bodies match the expected digest exactly. Eighteen additional HTTP checks cover all three manifests, all six service documents, the train document, representative audio and available geometry. Each matches its staged hash. The live in-app library shows the six Piccadilly choices and the 1973 Stock pairing. Selecting the remastered Arnos Grove service through the library and pressing Play reaches the rendered cab at Barons Court; the browser reports no errors or warnings. Screenshots `live-library.png` and `live-cab.png`, plus `browser-console.json`, retain that bounded startup evidence. The live browser tab is left paused for user review.

All 30 focused announcement, review-policy, family, sibling, hosting and FLAC tests pass. Application and explicit publisher TypeScript checks pass. Prior verification still applies to the byte-identical recordings: six complete driving replays, 378 speech events without overlap, complete ordinary-player captures, audio hold/resume and Chrome decode coverage. This release does not claim another full production drive, new artwork acceptance from automated checks, Firefox/WebKit coverage or independent legal clearance.

Private evidence and recovery records are under `reference-content/piccadilly-card-announcements/publication-2026-10-28/`: public/authenticated before-and-after catalogs, `release-review.json`, preflight and dry-run records, upload log, copied publisher receipts, `production-verification.json` and browser screenshots. The durable complete reviewed delivery remains `reference-content/piccadilly-card-announcements/review-flac-v3/`; canonical WAV masters and saved authoring candidates remain unchanged.

For rollback, merge removal of only the newly added Piccadilly records and version pointers into the then-current production catalog, retaining any intervening unrelated updates. Do not blindly restore the whole saved before catalog over newer publications. New immutable packages may remain unlisted; no global CDN purge is claimed or required for this versioned release.
