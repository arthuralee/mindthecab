# Piccadilly Knightsbridge announcement recovery

25 October 2026. The Knightsbridge recording was valid **4-bit IMA ADPCM WAV**, rather than malformed audio. The route importer rejected it because station-cue duration validation required PCM. The user requested a patch after the missing clip was identified.

`normalizeBrowserWav` now decodes mono/stereo 4-bit IMA WAV blocks offline to signed 16-bit PCM. Sample rate, channels and decoded samples are retained; no resampling, gain change, replacement voice or runtime codec was added. Decoder validation covers block layout, predictor indices, chunk bounds and optional `fact` frame counts. Other ADPCM variants remain outside this decoder's scope and fail validation. The IMA/DVI quantizer and WAV channel grouping follow the standard format; the actual clip's output was independently compared with [FFmpeg's IMA WAV decoder](https://ffmpeg.org/doxygen/trunk/adpcm_8c_source.html).

## Saved recording and publication

The original source is `Routes/Piccadilly Line/Sound/Piccadilly.Line/aa_kbrg_eb.wav`, SHA-256 `f07775fb00438fde69a450f0999a356f6088f8f29a2cbe3185260121591062a4`. The decoded WAV is SHA-256 `1edde530c8f0d1927e52b7f6908a39cdb4fe2b8e278c212e6cefd8ca515a6dc5`, 340,414 bytes, 170,185 mono frames at 8,000 Hz (21.273125 seconds). All 170,185 decoded samples match FFmpeg exactly. Source clipping is retained.

The saved source-bound recovery pack is `reference-content/piccadilly-announcement-repair/saved-v1/`. `tools/content/repair-piccadilly-announcements.ts --save` is an explicit one-time authoring step which validates the original source route hashes and station cue references. Ordinary family publication calls `repairSavedPiccadillyAnnouncements` and mechanically consumes the saved PCM, candidate mapping and pins. Source/stop/hash or existing-recording conflicts stop publication. Restore these ignored saved inputs on another checkout; they are required publication inputs, not committed asset binaries.

Three variants receive the original arrival clip at Knightsbridge's existing 72,596 m stop:

| Variant | Source station line |
| --- | ---: |
| `route-271185886551b137` (Peak) | 525 |
| `route-9b87780711d458fa` (standard) | 526 |
| `route-a368af6e90c8a22e` (Wood Green) | 531 |

Each launch has a saved `scenarioOverride.serviceStops` array. Those three corresponding arrival bindings must also be updated, otherwise the loader replaces the repaired package's stop list with an unbound list. No stop positions, timetable fields, scenery, signals, brightness, train handling, existing recordings or unrelated catalog records were changed. Historical audio-omission evidence is retained and explicitly marked as resolved in the variant import reports.

`tools/content/publish-piccadilly-announcements.ts [--activate]` stages only the affected route family, verifies closure against the current library, checks semantic preservation, and guards activation with catalog/all-owner manifest hashes. It retains the previous family and catalog. Activated output at `reference-content/piccadilly-announcement-repair/publication-qbFNTG/` was byte-compared with the browser-tested staged family and catalog before activation. Its staged public tree is partial after activation and must not replace the live library. `publication-m4P9N9/` retains the prior complete preview using symlinks for unaffected families.

## Verification and limits

- Production build and TypeScript checks pass, including a separate check of the scoped publication tool.
- All 46 focused audio import/duration, source recovery, family publication and announcement tests pass. Decoder tests cover a known vector, stereo interleaving, predictor reset, saturation, frame counts, malformed blocks and the actual bulk import path. Recovery tests cover the launch override, idempotence and conflicting inputs.
- Chrome decodes the saved PCM successfully. For each actual composed service, an ordinary-control simulation replay from Baron's Court reaches Knightsbridge and emits its arrival cue. Feeding that actual event into `TrainAudio` starts one voice; repeated delivery of the same event does not duplicate playback. All three variants report one playback and no audio/page errors. Arrival alignment is about 1.9 m short, within the existing 5 m short-stop tolerance. This was a bounded simulation/audio check, not a full scenic drive or human listening acceptance.
- Post-activation canonical verification and preservation evidence are saved at `reference-content/piccadilly-announcement-repair/evidence/verification.json`; browser results are in `evidence/browser.json`. The current verification covers 256 launches, 15 families, 71 variants and 10,345 pinned files, preserving all 14 unaffected family manifests.

This restores the supplied Knightsbridge clip. It does not create announcements for other stations where the source route assigns none.
