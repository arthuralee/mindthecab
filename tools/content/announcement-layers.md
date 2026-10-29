# Saved announcement layers

`announcement-layer.ts` authors and installs explicit recording sequences through existing station-arrival, scheduled-departure and distance-cue fields. It does not change the player or infer stations, destinations or recording families from filenames.

```sh
node --import tsx tools/content/announcement-layer.ts author <plan.json> <recording-root> <fresh-candidate>
node --import tsx tools/content/announcement-layer.ts stage <public-root> <saved-candidate> <fresh-work-root> [plan.json] [previous-candidate]
node --import tsx tools/audio/verify-announcement-layer.ts <work-root>/public <saved-candidate> <fresh-report.json>
node --import tsx tools/content/preview.ts <work-root>/public 0 --isolated
# After checking the staged candidate; local registration preserves a recoverable archive.
node --import tsx tools/content/announcement-layer.ts activate <work-root>
```

Authoring accepts hash-pinned, complete signed 16-bit PCM WAVs with matching sample rates/channels. It copies their PCM verbatim into saved sequences with explicitly selected silence between clips. Independently decoded codec fragments, resampling, gain changes, synthesized speech and creative generation are not part of this tool. Optional Git blob pins independently verify upstream files. Actual saved output bytes and `pins.json` are authoritative; packaging never composes or downloads recordings.

Plans explicitly name each source, sequence, family, variant, source-route hash, complete station/timetable anchors, old cue/recording signatures, replaced station sounds, removed speech cues, new cue positions and retained-recording relocations. The publisher refuses unknown/changed targets and conflicting audio. It keeps old assets, non-audio service fields, launch identities, train pairings and unrelated families exact. Launch stop overrides are updated independently while their non-audio fields remain intact. Changes stay private until the entire plan validates.

Each affected variant owns pinned `ANNOUNCEMENTS.json` evidence. Existing `REMASTER.md` notes gain the saved audio layer and review status. The scoped stage verifies closure, non-audio preservation and idempotence, then snapshots all live owner manifests and the catalog. Activation rechecks the live/staged snapshots and candidate, preserves `original-public/`, and changes only the selected owners/catalog. Concurrent edits require a fresh stage. An activated stage has moved owners and must not be reused as a complete preview.

An explicit sequence update declares `sequenceUpdate.previousCandidateSha256` and its reason in the plan, and passes that saved predecessor to staging. The publisher verifies the complete installed predecessor, unchanged source mappings, family/station/timetable/cue anchors and sequence identities before replacing any audio. Unknown predecessors, partial installations, source changes and attempts to install a different layer still fail. Unchanged compositions retain their asset identities; older files remain recoverable. Remaster notes append the new candidate rather than erasing the previous record.

The replay verifier drives every matching launch with the ordinary controller and source signals, checks all stops and expected announcement events exactly once, and compares complete speech durations for overlaps. It takes canonical WAV master packages, not encoded delivery trees. This is simulation-trigger evidence; use the [browser guide](../../tests/browser/README.md) for actual audio playback, held-announcement checks and captures. Cue captures validate decoded duration and wait on the audio clock until the voice finishes naturally, rather than assuming wall-clock time equals rendered audio time.

## Piccadilly card layer

The authored plan is `content/piccadilly-card-announcements.json`. Its source is Rail-Announcements' `tfl-piccadilly-line` at commit `7cb51d0e5170fcafc8e37a0e1bb01a505757dc9b`. The checked-in complete announcement WAVs are used; upstream decoder/extractor code is never executed. Current saved candidate: `reference-content/piccadilly-card-announcements/saved-v2/`, with `saved-v1/` retained as its verified predecessor. V2 follows Arthur's corrected dwell order: station name, interchange, then Piccadilly service destination. It changes only 20 compositions, with identical recordings, silence and total durations. It supplies all three existing services in both route editions, retaining the accepted 1973 Stock train.

`piccadilly-card-announcements.ts` registers the saved layer during family aggregation. The older Knightsbridge repair validates an installed card layer instead of restoring its superseded arrival call. Missing candidates, changed source hashes, changed stops/timetables and incomplete bindings fail publication. An older material/station sibling candidate remains guarded by its original source and parent hashes; it must be explicitly rebased before replacing these later audio owners. Do not loosen its guards or regenerate reviewed artwork to republish audio.

Local acceptance and public distribution are separate. `content/piccadilly-card-review.json` pins the exact candidate and records acceptance and recording reuse evidence separately. Non-dry-run hosting publication requires candidate acceptance and either resolved reuse terms or an explicit documented human decision to publish with reuse unverified. The latter uses `recordingReuseStatus: unverified-user-approved` and `publicationDecision: publish-with-unverified-recording-reuse`; missing evidence, a stale candidate or a pending acceptance still blocks upload. A user's release instruction does not establish an upstream licence or an exemption for free sites. Arthur gave that release instruction on 28 October 2026; the review file preserves the uncertainty and his actual words. Earlier packaged candidate notes describe the initial pending gate, before this subsequent user decision. FLAC delivery still runs separately from canonical WAV masters using the established `flac16-v1` pipeline.

Regression coverage:

```sh
npx vitest run tests/announcement-layer.test.ts tests/piccadilly-announcements.test.ts tests/piccadilly-card-review.test.ts tests/content-families.test.ts tests/remaster-route-sibling.test.ts tests/hostingPublisher.test.ts tests/flac-delivery.test.ts
```
