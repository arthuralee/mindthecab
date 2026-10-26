# F Line source announcement recovery

Arthur requested repair of the missing F Line announcements on 25 October 2026 and explicitly retained the different services. All 36 full source variants, the two three-stop previews, their launch IDs and train pairings remain available. This is a saved content/audio binding repair; application runtime, scenery, track geometry, stops and timetables are unchanged.

## Original archive verification

The original download is `~/Downloads/nyc-original-backup-2026-10-24/NYCT-F [v5.0] Release Candidate #1.00000001.rar`, SHA-256 `a058da99f11dc49f6950a137ac53307f70a1802675f2ca45d1f7368e7352dd4f`. A fresh, read-only extraction of its Route and Sound directories was compared directly with the installed source: **all 426 files were byte-identical**. The existing original extraction manifest independently agrees. No downloaded executable or plugin was run.

The archived NTT `F [CI To 179 - Culver LCL - 6 Av LCL - Queens EXP - Hillside LCL].csv`, line 2579, explicitly requests `CulverS\F6\AveX_arr.flac` at 3177 m. The archive contains `Sound/CulverS/F6/AveX_arr.wav` and no same-path FLAC. Other repeated mismatches include `kingshwy` versus `Kings Highway`, `EBway` versus `East Broadway`, and `vanVyck` versus `Van Wyck`. The high error count reflects reuse of these paths across variants. These defects exist in the downloaded release candidate; extraction did not rename those files.

The pinned OpenBVE source's `Path.CombineFile` and `Route.CsvRw` sound locator perform case-insensitive lookup but do not provide these NYC-specific filename/extension mappings. No matching NYC sound compatibility mapping was found in its compatibility XML. This source inspection and archive audit are distinct from an end-to-end native simulator listening comparison.

## Source-bound mappings

`tools/content/fAnnouncementSources.ts` preserves an exact recording except for the reviewed Queens Plaza station-context correction below, then permits an unambiguous same-directory/same-stem extension correction. Explicit F6 station-name aliases preserve arrival/departure roles. It does not perform fuzzy lookup or search other routes.

Two categories use supplied sibling recordings rather than claiming identity with an absent file:

- Missing F8 base cues use F5 recordings. The supplied F8/F5 folders share 82 byte-identical files; their two differing existing recordings remain intact. This recovers absent base recordings without overwriting route-specific clips.
- Four absent F6 departure roles (`75_dep`, `sutphin_dep`, `169_dep`, `last_dep`) use the corresponding supplied F5 station/role recordings. Their voice may differ. These are explicit compatibility substitutions, not recovered original F6 bytes.

No speech was generated or assembled and no recording gain was changed. Valid audio bindings remain untouched; the reviewed wrong-station bindings below are corrected using exact prior source hashes. The candidate records each requested path, resolved source path, reason, original hash, saved output hash and duration. Source chainages and station cue roles are retained; restored departure durations are measured from the chosen saved recording.

## Publication and verification

The current private saved input is `reference-content/f-announcement-repair/saved-v2/`, containing `candidate.json`, its SHA-256 pin and hashed audio outputs; v1 remains prior evidence. Authoring is explicit: `node --import tsx tools/content/author-f-announcements.ts <fresh-candidate-directory>`. The saved candidate is authoritative; ordinary family publication consumes it without reconverting source audio. Restore this private input alongside other saved content inputs when moving the project. A missing, changed or stale candidate must be restored/reviewed rather than silently dropping repairs.

`tools/content/repair-f-announcements.ts` applies the saved mappings only to matching source hashes and exact stop/announcement anchors in a private canonical tree. It preserves existing recordings, rejects conflicting bindings, records recovery in each affected variant's import evidence and is idempotent. Family aggregation/publication reapplies it after overlays so a source republication does not erase recovery. Source-only fixtures and unrelated families are unaffected.

`tools/content/publish-f-announcements.ts <fresh-work-directory> [--activate]` copies only the F family, verifies the complete staged library using links to unaffected owners, rechecks the live F manifest and catalog, then switches that owner and its matching catalog cue fields with recoverable backups. Launch-specific `scenarioOverride.serviceStops` previously shadowed recovered package cues; their missing sound IDs/durations are repaired as well. No route choices, launch identities, train pairings, scenarios, stop anchors or schedules change. The private staged tree becomes partial after activation and must not replace the live library.

The repair adds **494 distance-triggered announcements and 377 departure cues across 34 services**. Across the 36 full services, announcement triggers increase from **730 to 1,224** and departure cues from **871 to 1,248**. All referenced normalized announcement/station cues resolve; two services and both previews already had their retained bindings. Mechanical comparison verified every full service's non-audio data, all prior assets and existing announcement bindings. The only catalog changes are the corresponding 4,524 missing sound ID/duration fields across existing train-pairing overrides; all non-audio catalog data is unchanged.

Unit tests cover known path corrections, exact-file precedence, cue roles, ambiguity/unsafe paths, source conflicts, launch override bindings, preservation and idempotence. Family/retirement regressions and TypeScript checks pass. The initial canonical staging verified 256 launches, 15 packages, 76 variants and 10,391 pins; final publication rechecks the current library rather than requiring these snapshot counts. A separate reaggregation of the unrepaired original F owner recreated all 1,224 announcement and 1,248 departure bindings through normal family packaging. Chrome successfully decodes all 204 distinct saved recordings referenced by the candidate. In actual driving, the restored original Coney Island departure cue fired once at 22.65 s and the restored NTT next-stop cue fired once at 1,585.53 m / 93.90 s, without browser/session/audio errors. Playback evidence and recordings are saved under `reference-content/evidence/f-announcements/`; these bounded checks do not constitute full-route human listening acceptance.

A concurrent R46 configuration publication changed the catalog during the first activation check. The guard rejected that stale switch without changing live content. The subsequent stage reconciles the latest train configurations and retains all current route/launch IDs.

Activation completed from `reference-content/f-announcement-repair/publication-v3/`, retaining the preceding F owner and catalog there. The activated owner is byte-identical to the browser-reviewed stage. All 38 F choices remain, and comparison against the latest pre-switch catalog confirms that its only changes are sound bindings/durations. A fresh launch on the main local server also verifies audio initialization and scenery delivery with the latest train configuration.

Original archive proof, before/after summaries, source candidate and publication snapshots are private ignored evidence under `reference-content/f-announcement-repair/`. Source data, generated assets and recordings are intentionally outside Git.

## Best-match station-context check

Arthur subsequently requested a quick check and authorized matching broken cues to the best available supplied recording. A filename/route-context comparison covered all 1,224 approach announcements (their station markers are 83–190 m away) and 1,248 departure roles. The recovered aliases distinguish Roosevelt Avenue from Roosevelt Island and the historical Lexington/53rd Street routing from the 63rd Street routing. The four F6 sibling departure substitutions match the same onward stop sequence used with the corresponding F5 source recordings.

This check found eight historical 53rd Street services whose source Queens Plaza station declaration incorrectly repeats `CulverS/F6/Ely_dep.wav`. The pack supplies `CulverS/F6/QP_dep.wav`, which other historical variants already use at Queens Plaza. V2 chooses that recording only for the Queens Plaza departure role and retains Ely at its own 23rd Street station. Replacing an existing binding requires the explicitly pinned prior Ely recording hash; unknown/custom mismatches still fail. Launch overrides and measured cue duration change together. Earlier recovery evidence remains in the variant's recovery history.

The correction was activated from `reference-content/f-announcement-repair/queens-plaza-review/` with recoverable F/catalog backups. Eight route bindings and 48 launch copies are verified. `tests/browser/f-queens-plaza.mjs` checks all affected mappings, verifies Ely remains intact, jumps to Queens Plaza in the actual service and observes the correct cue playing once without session/audio errors. Evidence is under `reference-content/evidence/f-announcements/queens-plaza/`. This is a source-context and playback check; no full spoken-word transcription or human listening acceptance is claimed.
