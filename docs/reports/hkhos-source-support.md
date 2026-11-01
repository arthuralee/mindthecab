# HKHOS source support — 1 November 2026

Arthur requested adding the missing import support after the [source intake](hkhos-route-intake.md). This authorizes generic format/core work needed for the local imports, separately from content remastering. Downloads and derived content remain personal-use local-only; production publication is not authorized.

## Source text and expression parsing

The shared source decoder now recognizes authoritative UTF-16LE, UTF-16BE and UTF-8 byte-order marks. Malformed BOM-marked Unicode fails instead of being reinterpreted as Big5. Unmarked UTF-8/Big5 handling remains unchanged. Source bytes and hashes are not rewritten.

The generic CSV expression reader now distinguishes declaration indices from track arguments. It removes one complete argument wrapper from Hmmsim-style expressions while preserving literal parentheses in filenames and station names. Native `.Load(...)`, comma/semicolon pole indices and `$Chr(...)` are supported. Expressions split before character expansion, so an escaped comma cannot create another command. Damaged descriptive comments remain literal metadata; malformed operating expressions and unsupported macros still fail. No route identity or source filename controls this behavior.

`tests/csv-syntax.test.ts` covers both UTF-16 byte orders, malformed Unicode, source lines, indices, nested filenames, wrapped station arguments, escaped/literal commas, Unicode characters and rejection of unsupported or malformed expressions. The five-file focused parser/converter check passes 41 tests; application typechecking passes. The broader suite has 587 passing tests and the previously documented LT1973 saved-cab test expecting three pairings where six already exist.

The committed normal-player fixture check passes with installed Chrome, with evidence under `test-results/content-service-9JFg0D/`. `npm run test:fixture` in the shared working tree additionally runs pre-existing, uncommitted Settings-persistence assertions that currently time out at the Settings button after the terminal. A temporary copy of the committed check was run without changing that file and removed afterward. The missing bundled Chromium installation was avoided through the documented `BROWSER_EXECUTABLE` override. Preview/browser processes closed normally.

## Versioned train data and notch delays

OpenBVE 1.x numeric header suffixes are now retained as `sourceFormatVersion`; unknown future major formats remain rejected. Modern source power/brake delay lists are retained in optional `notchDelays`, indexed by the actual notch before the change and extended using the last source value. Scalar packages retain their existing shape and behavior. Electric motor-brake delays are separated from locomotive-brake fields according to the native header/version rules.

Unversioned `OPENBVE` delay lists use their first scalar value, matching the pinned native parser rather than inventing a newer header. Versioned lists validate every active value; negative/nonfinite fields fail with source locations. Original Train.dat bytes are not modified. This distinction follows `TrainDatParser.cs` and `AbstractHandle.GetDelay` in the saved OpenBVE source and the [official train.dat reference](https://openbve-project.net/documentation_hugo/en/trains/train_dat.html).

All **23 supplied player-train configurations** now parse with their original handling data. The private `batch/reports/train-format-support-audit.json` records source versions, notch lists, masses and notch counts. This is parser/physics evidence, not cab or native-plugin acceptance. Five focused train, service, replay and converter files pass **60 tests**, including independent before/after delay timings, short-list extension and native legacy/version distinctions. Typechecking passes. The committed normal-player fixture passes again after the core change; evidence is `test-results/content-service-MXIkuZ/`. The shared uncommitted Settings test issue above remains separate.

## Offline include and random expansion

The ordinary converter now compiles weighted includes, nested relative includes, include chainage offsets and integer random choices into a reproducible saved instance. Input hashes, weights, selected alternatives and complete line-origin mappings remain in source IR and canonical import evidence. Missing files, unselected missing alternatives, package escapes, symlinks, cycles, invalid weights/bounds and resource limits fail. No missing include is discarded into a playable service. The [bulk guide](../../tools/bulk/README.md#saved-csv-source-expansion) documents the shared module and saved-input contract.

Native semicolon chainage annotations are retained. The malformed optional pole declarations in the supplied Hmmsim files are reported without reconstructing or joining their lines, under the already authorized optional-scenery policy. Explicit malformed Track statements remain errors.

The six-file source-expansion/parser/converter check passes **34 tests**, and application typechecking passes. The complete main-document syntax audit now accepts **37/40** source documents. Two LOHAS Park documents reference the absent `TKL_up_plugin.inc`, and the Disneyland depot document contains a station statement followed by an extra `()`; those remain unresolved source input issues rather than silent repairs. Private evidence: `batch/reports/expanded-syntax-audit.json`.

## Native compatibility signal references

The CSV adapter now handles undeclared SigF indices 0–8 using OpenBVE’s documented built-in compatibility fallback, retaining source section offsets, departure holds and the actual head pose. These use the already disclosed generic signal artwork. New optional pose data positions those generic heads; older packages retain their existing presentation.

For an undeclared index beyond the built-in range, the adapter records native rejection and does not invent a head or a signal binding. Separate authored sections remain intact. This follows `Track.cs` and the nine-entry compatibility signal table in the pinned OpenBVE source; it is distinct from guessing the meaning of an unknown animated state expression, which still fails.

Five focused CSV, generic-head, signal-state and bulk-publication files pass **42 tests**, including non-default source pose, exact section offset/departure binding and native invalid-reference behavior. Typechecking passes. Saved packages and source byte hashes are unchanged at this work-area checkpoint.

## Saved route events and replay parity

The shared CSV adapter and service now retain main-alignment buffer stops and typed destination-code events. Buffers stop the aggregate front at the declared position, record speed at impact and apply an emergency intervention; detailed derailment/rebound physics are not claimed. Forward player destination events honor player/all/AI applicability and disabled forward codes. Reset and station navigation restore source codes. Backward codes remain saved; the existing service is forward-driving, and moving AI trains are not added by this change.

Legacy `.Tr`, `.Transponder` and `.Pattern` commands now retain their explicit native-plugin diagnostic under the existing training-system limitation, rather than becoming unknown required commands or being misread as ordinary speed restrictions. No native DLL runs.

The player, full-service replay, audio-layer verifier and browser audio capture now use the same generic `serviceConfiguration` helper, preventing verification from accidentally omitting newly supported operating events. Replay de-duplication also includes buffer/destination data and per-notch delays. Six focused source/service/replay/fixture files pass **78 tests**, including an imported-CSV → player-configuration → collision/destination integration test. Typechecking and the hosted production build pass.

The small fixture was deliberately regenerated through its normal authoring tool after the train-parser change. Its existing unversioned OpenBVE rows 4/5 are locomotive delays, so electric motor delay is now correctly zero. Only five saved JSON files change; all geometry/audio assets remain exact. Source/tool hashes and build IDs are refreshed. Both reproducibility/full-driving tests and the committed browser check pass on the refreshed **79,368-byte** fixture, with evidence under `test-results/content-service-6X62nF/`. The earlier broad check identified the expected stale fixture pins plus the known LT1973 test; the fixture mismatch is now resolved by the focused rerun.

## Constant object orientation and source-path recovery

The animated-object adapter now bakes literal numeric X/Y/Z rotations into saved geometry before applying object translation, including normals. The default native axes and radian units are retained. Dynamic rotation scripts and alternate axes remain rejected; no expression evaluator is added. Both existing offline mesh loaders use the same transform. The supplied East Rail `sig_1512_staobj.animated` therefore retains its two counter/butterfly orientations instead of losing the complete object. The separate optional `signalkot.animated` still has unsupported refresh/state behavior and remains an explicitly reported scenery-conversion limitation.

The source-path registry now records two reviewed, hash-pinned package-local repairs. Both Po Lam route documents reference `k/up/poaend.wav` immediately after the Po Lam station declaration at line 1251. Their sole same-basename source candidate, `sound/tkl(up)/poaend.wav`, is a complete valid **19.330612-second** WAV. East Rail `swhsewege1b.b3d:732` references `.../road/cement_001.bmp`; every one of the six package-local candidates is byte-identical. The explicit `object/eal/road/cement_001.bmp` target matches the requested road folder and decodes as a **256×256** image. No source bytes, geometry, UVs or recordings are rewritten, and no file is borrowed from another package. Future conversions still fail if a registered target changes.

The existing authorized optional-scenery classification also covers native-rejected undeclared pole appearance, while retaining track alignment and the source error. It does not accept unknown section or signal semantics. Four focused object/conversion/recovery files pass **43 tests** and typechecking passes. Before this small offline follow-up, the refreshed full suite passed **603 tests**, with only the previously documented LT1973 pairing-count failure.

## Work remaining

The first restored text pass is a parser work area, not completed route conversion or a remaster. The fresh full import is running in independent `converted-v2` / `reports-v2` roots. Remaining source-data corrections require the user’s decision recorded in `content/source-batches/hkhos-source-corrections.json`; no correction is active while that plan is pending. Use new converted/report roots and preserve the first audited pass and the original archives. In particular, optional-resource omission approval does not justify dropping references that were merely wrapped incorrectly.
