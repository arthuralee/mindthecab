# M4 content library and player flow

This increment delivers the requested additional routes/trains and player flow. It is part of M4 areas A/B, not completion of the entire release milestone. M3 visual/listening review remains pending; Arthur authorized this work while unavailable to test. A side agent is authoring remasters separately, and this increment does not modify its saved assets.

## Playable content

Open the local preview at http://127.0.0.1:4173/. Choose a route and train, then prepare the service. The cab opens paused with a driving guide.

| Route | Three-stop service | Train choices | Presentation |
| --- | --- | --- | --- |
| Island Line | Sheung Wan → Central → Admiralty | A246, A279–A262 | Original imported scenery |
| Tsuen Wan Line | Yau Ma Tei → Mong Kok → Prince Edward | A246, A279–A262 | Original imported scenery |
| Island Line — Remastered | Sheung Wan → Central → Admiralty | A246 — Remastered cab | Separate package; upgraded scenery at 390–870 m, original scenery beyond |
| NYC Subway F | Stillwell Avenue–Coney Island → West 8th Street → Neptune Avenue | R46 | Original source scenery and normalized source cab |

Original A246 uses its source 2D cab; the separate remastered A246 uses the saved dimensional cab and revised acoustics with the same handling data. A279 uses generic instruments because the active source animated cab and native plugins are unsupported. Selecting A279 loads its own train parameters, motor tables and available recordings; it is not an A246 relabel. Journeys take about four to six minutes under the assisted command-driven replay. Authored timetables and dwell rules remain explicit compatibility substitutions.

The catalog lists other downloaded content with reasons it cannot yet be selected. The NYC compatibility increment adds one selected F CSV service and the eight-car R46 package; other F variants, the four-car R46 and unvalidated HK variants remain outside the supported scope. The supported slices do not imply full original-route coverage or arbitrary BVE support. Detailed source evidence, omitted source cues and import limits are in [HK content compatibility](m4-content-library.md) and [F source compatibility](nyc-f-source-dependencies.md). The shared package boundary is documented in [canonical railway content](../content-format.md).

## Player flow

The library shows stops, distance, approximate journey time and compatibility notes. In the cab, the service menu provides controls, pause/resume, master sound volume, display quality, restart and return to library. Settings persist locally and can be reset. Completion shows elapsed service time and stops served, followed by replay or another service. Failed selection/loading offers retry and a library link.

Input remapping, detailed stopping/punctuality scoring and the full M4 audio listening acceptance remain later work. The additional original route packages currently load together before play; only the existing M3 sample uses streamed scenery. M4's full performance/browser matrix has not been measured for these additional packages.

## Content checkpoints

| Selection | Build ID |
| --- | --- |
| island-line-a246 | `2b6ba42ef1adc6ecd9f1` (unchanged) |
| island-line-a279 | `875a7e845953a97fbf47` |
| tsuen-wan-a246 | `75eccf4f25e788bd62ff` |
| tsuen-wan-a279 | `a8b458b83f1c87f78d56` |
| island-line-remastered-a246-remastered | `7edda7fa65019fa63d40` |

The M3 saved candidate remains `4ec6c3a5e05b4aa4593461dc`; its remastered sample ends at 870m. M2 remains `?demo=imported`, M1 `?demo=synthetic`, and legacy M3 `?look=remastered`. These links preserve comparison checkpoints while the root URL becomes the library.

The remastered library entry now has separate route and train IDs and an independent immutable asset directory, including its original scenery continuation. The normal selector has no Appearance control. It loads the package's pinned delivery manifest, cab and audio; changing a URL appearance flag cannot reskin a selected original service. See [independent packaging](m4-independent-remastered-package.md). The remastered route is selected by default, with partial coverage visible in the library.

Source content stays in `~/Downloads/bve`, accessed through ignored `reference-content/library`. Converted packages live under ignored `public/content`. Code, tests, tooling and reports are committed; source assets, remasters and browser captures are not. Normal library builds do not generate art. A saved remaster from the side agent needs explicit route coverage, compatible bindings and packaging/review before it is offered for a selected service.

## Verification

The later F/R46 increment is recorded in [its handoff](nyc-f-handoff.md). Final verification passes 169 tests, all six package checks and six full service replays. A full F browser journey verifies keyboard controls, signals, source audio, completion and restart; a subsequent scenery-only extension has its own terminal-view check. All existing HK content identities and replay timings remain unchanged. The remaining paragraphs preserve the earlier checkpoint evidence.

The separate-remaster follow-up passes 141 tests across 29 files, all five package verifications and all five full headless service replays. The new remaster matches original A246 handling at 235 simulated seconds. Browser checks verify its own route/train identities, live cab, 29 decoded sound buffers, keyboard departure and streamed original continuation at 1420m; all 149 content requests stay within its own namespace except the catalog. Legacy M2/M3 checkpoints also pass. See [runtime evidence and exact tested versions](separate-remaster-runtime.md).

The final metadata naming revision was rebuilt and passed the player-flow browser check. Root reviewed the departure and continuation captures, desktop/mobile selector captures, code and request evidence, then confirmed the separate default route/train and launch URL in the in-app browser. Final selector screenshots are under `reference-content/evidence/separate-remaster/library/`; the production library remains on port 4173. See [selector verification](ui-redesign-library.md). Changes are committed by work area; content assets and the side agent's NYC remaster work are excluded.

For the earlier four-service increment, root independently ran 127 tests across 28 files, TypeScript checking and all four package verifications successfully. Each package has verified hashes and resolved required mesh/event/dependency references. All four original headless service replays complete three stops with ordinary driving commands and each selected train's dynamics; exact results, now including the separate remaster, are in [the replay evidence](m4-library-replay.json).

Browser integration status and evidence are recorded in [runtime selection](m4-runtime-selection.md) and [player experience](m4-player-experience.md). Browser testing identified and repaired two A279-specific issues: its zero-frame source Motor2 WAV could not decode, and absent optional equipment sounds needed to remain optional at runtime. The former becomes exactly one silent PCM frame offline with original source hash and conversion provenance retained; source Downloads files remain untouched.

Production Chrome 156.0.8078.47 checks passed for all four combinations: selected identities/cabs, boarding guard, door closure, brake release, power, actual movement, decoded sounds, restart and library return. The complete Tsuen Wan/A279 browser journey served all three stops in 272.95 simulated seconds, displayed paused results and reset cleanly for replay, with no page or audio errors. This full journey used the existing assisted driver through ordinary controls; the four shorter departure checks used direct keyboard controls. Player settings/navigation, delayed or refused audio-start cancellation, explicit M2 and pinned M3 comparison checks also passed.

Evidence is retained under ignored `reference-content/evidence/m4/{sessions,completion,checkpoints}`. Root reviewed the desktop/narrow library screenshots, code, package hashes and full-journey result data independently. A final visual-only correction sizes the generic instruments independently of the old source-cab bitmap; its targeted validation is recorded in the runtime report. Root then exercised the final production preview through the in-app browser at 1280 × 720: chose Tsuen Wan/A279 in the library, checked compatibility notes, began the service, waited for boarding, closed doors, coasted/released brakes, applied power, observed movement at 2.0km/h, applied brake, paused and returned to the library. The generic instruments and forward track were visually inspected. The local preview remains running on port 4173.

## Review when available

1. Select Tsuen Wan Line and A279–A262, then prepare and begin the service.
2. Wait for boarding, close doors with O, release brake with C and add power with D. Brake with K; release with J.
3. Try Menu → Sound & display, pause/resume and restart. Return to the library and compare the same route with A246.
4. Select the separate Island Line — Remastered route and A246 — Remastered cab to revisit the existing sample. Its package includes original scenery beyond 870m.
5. Complete a service to review results and replay. Listening quality and driving feel remain for user feedback.
