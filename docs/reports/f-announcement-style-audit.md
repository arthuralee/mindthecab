# Retained F announcement forensics

Subsequent update: the 150 Automatic Local findings were corrected and published in the [Automatic F repair](f-automatic-announcement-repair.md). The 28 Manual findings remain separate. The following records the pre-repair audit state.

27 October 2026. Arthur requested auditing station/route calls, initially suggested FLAC versus WAV as a clue, then explicitly requested independent forensics and prioritizing mistakes introduced by our import/repair/consolidation. This is an audit. No content, operating data, catalog, application or production package was changed.

## Finding: our repair chose the wrong recording family

The active 12-variant package has 825 bound approach/station calls. It has 178 cross-set bindings across 10 variants under the reviewed Manual/Automatic source-family classification. Every one of those 178 was **added by our announcement repair**; none was a preserved, working pre-repair binding. The current remaster/consolidation exactly matches the saved repair candidate's selected original recording hashes. The fault is therefore the offline recovery selection, rather than R2 caching, content-hash deduplication or a later remaster swapping files.

| Selection | Variants | Cross-set calls |
| --- | ---: | ---: |
| Automatic Local, Kings Highway | 1 | 73 of 80 |
| Automatic Local, Coney Island | 1 | 77 of 89 |
| Manual Local, both starts and routings | 4 | 6 per variant, 24 total |
| Manual Express, both starts and routings | 4 | 1 per variant, 4 total |
| Automatic Express, both starts | 2 | 0 of 106 total |

Both Automatic Local services switch into the F6/SMEE recording family for most of the journey. All four Manual Local services use F7 calls approaching Union Turnpike and Parsons Boulevard, plus F5 departure recordings at 75 Avenue, Sutphin Boulevard, 169 Street and 179th Street. All four Manual Express services use the F5 terminal departure call at 179th Street.

The precise recovery paths were:

- 128 calls: unconditionally accept a same-directory/same-stem file with a different extension. This includes F6 `.flac` requests resolved to WAV and F7 `.wav` requests resolved to FLAC.
- 30 calls: the explicit F6 station-name aliases always choose a WAV, including when the requested Automatic Local call was a FLAC.
- 20 calls: four absent F6 departure roles deliberately substituted F5 recordings. The earlier report disclosed a possible voice difference, but this violates a consistently Manual selection.

These decisions live in `tools/content/fAnnouncementSources.ts`, then are saved in the recovery candidate and consumed by packaging. Restoring missing audio was treated as sufficient; recording family and the service's next-stop sequence were not selection constraints. The resolver remains unchanged by this audit. Fixing container labels or renaming files would not fix the chosen recordings.

## Independent evidence and attribution

A fresh, read-only extraction of the original RAR's Route/Sound directories independently compared **all 426 files / 139,480,317 bytes** against the installed source: every byte matches. Archive SHA-256 is `a058da99f11dc49f6950a137ac53307f70a1802675f2ca45d1f7368e7352dd4f`. Shared extraction path/type/size guards were reused; no downloaded code was run. This rules out extraction shuffling or subsequent modification of these inputs. It does not claim every original route reference or native playback behavior is correct.

The pre-repair package manifest has SHA-256 `f506bc8967ead5ca2779176c54c5b64edaf3bd6d1e2aedd103cfc5799aef1ebb`, matching the original activation record. For the 825 current calls:

- 527 preserve the pre-repair recording's exact original source hash.
- 294 were added by our repair, including all 178 cross-set findings.
- Four replace the original wrong-station Ely departure with Queens Plaza's supplied recording, as separately reviewed earlier. They remain in the same recording family.

Every active original CSV hash, normalized service pin, delivered audio pin and original recording hash was checked. All 72 authored launch aliases use the same cue IDs/durations as their route packages; there are no override mismatches. The 12 audited normalized services match the currently deployed F owner `v-89d459a294f775d6c6e7`, manifest SHA-256 `8d1a5ce336c6d794ffe827c618a8ea97a7f1faf52957ccf475d3a836cefcd3a8`. Production verification was read-only.

FLAC/WAV was treated as a hypothesis, not the classification rule. Original exact-path references establish F6 as the SMEE recording set; clean NTT Express controls use F7. F5 and F7 share 50 byte-identical same-name recordings; F8 and F5 share 80. Across the complete supplied variants, valid original references count 1,285 SMEE→F6 and 333 NTT→F5/F7/F8. There are also 48 NTT→F6 references in other supplied variants, so neither the NTT folder nor a file suffix alone establishes consistency. The authored audit policy records these source-family associations, while regression fixtures deliberately contradict WAV/FLAC heuristics to verify the tool uses explicit provenance. All 385 original audio containers match their file extensions; that fact alone says nothing universal about their voices.

## Spoken-call checks and limits

Local, unprompted English speech recognition transcribed 164 source paths: all currently referenced recordings plus selected same-station alternatives. The current package uses 157 distinct original recording hashes. Engine/model versions, model hashes, input hashes, timestamps and confidence are saved. No recordings were uploaded and no station-name/Manual/Automatic prompts were supplied. Proper-name errors are conspicuous in noisy F6 recordings; these transcripts are review evidence, not authoritative full-route transcription or a speaker classifier.

An additional concrete repair risk appears at Kings Highway on all four Manual Express selections: the newly recovered `F6/Kings Highway_dep.wav` transcribes as “The next step is Avenue P,” while the service's next stop is 18th Avenue. The original Automatic Express recording explicitly calls 18th Avenue. This shows why a correct station and cue role alone are insufficient for replacement selection. The candidate is separately recorded for listening review; it is outside the 178 cross-set count. Some other next-stop inconsistencies appear in **preserved** calls, so they must be investigated separately rather than attributed to the repair.

## Recommended correction scope

Re-author only the offending saved cue bindings, with explicit recording-family and station/onward-stop matching. Preserve working source recordings, exact source/stop guards, the accepted Queens Plaza correction, all 12 retained variants, existing launch aliases, geometry, timing, train handling and artwork. Two Manual Local approach alternatives already exist in F6; the four missing manual departure roles have no matching same-role F6 files, so automatic cross-set substitution must not be silently repeated. Review available alternatives or obtain an explicit missing-recording decision. No automatic global extension swap, reimport or runtime naming logic is appropriate.

The read-only auditor is reusable and tested for explicit provenance independent of source/delivery containers, baseline attribution, stale source/pin rejection, coverage gaps and launch overrides. Six focused TypeScript tests, the Python recording-plan confinement/hash test and full TypeScript checking pass. No repair or production activation was performed.

Private detailed evidence: `reference-content/f-announcement-style-audit/retained-final/` contains all 825 cue rows and 178 mismatches as JSON/CSV. `original-rar-fresh/verification.json`, `forensics.json`, `transcription-base-en/` and `production-verification.json` retain archive, attribution, speech and production checks. These inputs and recordings remain private and uncommitted.
