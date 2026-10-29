# Piccadilly dwell announcement order

28 October 2026. Arthur corrected the dwell order to **station name → interchange → Piccadilly service destination**. The saved audio now follows that order at every interchange in all six original/remastered route choices. The existing “Change here…” recordings are retained; the correction exchanges their position with the destination phrase.

The corrected candidate is installed locally and its targeted production upload is in progress. Production versions and readback evidence are recorded below when activation completes.

Exactly 20 compositions change, shared by 60 arrival bindings. Their source recordings, silence, sample count, byte count and total duration remain exact. The other 46 compositions retain their bytes and asset identities. Mind-the-gap messages retain their existing final position. Next-stop calls, departure warnings, termini, cue positions, timetables, operations, train data, scenery and the existing radio relocation are unchanged.

Current saved input: `reference-content/piccadilly-card-announcements/saved-v2/`, candidate SHA-256 `fab3cad58851ba15a01b1a0f98afe6339199c0e8b5c5ac5731b9d1c864c543f0`. Its immutable predecessor remains `saved-v1/`, SHA-256 `3f86ee510a88c05f3c394ba28a67551ff030fc819139e97a81d798b9555482a7`. The plan declares that predecessor explicitly. The publisher verifies the installed old layer, unchanged source and operating mappings, and existing bindings before replacing compositions; arbitrary layer changes still fail. Generic family reaggregation upgrades the verified predecessor and retains the corrected saved audio. Old assets and the complete pre-correction owners/catalog are recoverable.

The exact requested correction is recorded in `content/piccadilly-card-review.json`, retaining Arthur's prior publication instruction and the existing unverified recording-reuse status. No new recording source or application behavior is introduced.

## Verification

- All 31 focused announcement, review, family, sibling, hosting and FLAC tests pass, including migration, idempotence, stale-predecessor rejection, trigger preservation and unchanged asset checks. Application and explicit offline-publisher TypeScript checks pass.
- Six complete ordinary-control replays emit the same 378 speech events exactly once, without overlap. Composition durations and all trigger/timetable mappings match v1 exactly.
- Complete ordinary-player captures cover corrected King's Cross and Holborn arrivals, including both destination recordings and a sequence ending with mind-the-gap. Both finish naturally, have finite samples and zero clipped output samples. The largest measured capture peak is 0.582.
- The hold/resume check passes when rerun alone. The initial concurrent run encountered an audio startup clock delay (0 seconds before the hold and 0.363 seconds after its fixed 700 ms resume wait), below the harness's 0.4-second wall-time expectation; it reported no audio errors or replayed voices. Both attempts remain saved.
- All 40 new physical FLAC files across the two independent route owners decode in Chrome at native rate and 48 kHz. The train's production version is unchanged.
- Family reaggregation from the prior complete saved review library applies the explicit sequence update and passes dependency closure. Local full-library activation verifies 112 launches, 16 owners, 43 variants and 11,095 pinned files.

Private evidence is under `reference-content/piccadilly-card-announcements/dwell-order-2026-10-28/`: composition preservation, complete replay, browser captures/metrics, hold checks, old-layer reaggregation, the recoverable local stage, and publication preflight. Temporary preview servers are stopped after capture. Fixed-step simulation and bounded captures do not establish a new full production drive or independent listening review of every recording.
