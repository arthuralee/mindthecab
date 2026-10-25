# Inactive work closeout — 25 October 2026

The user requested an audit and disposition of the uncommitted departure scenery and R46 cab work after its agents stopped. Both work areas contain useful saved preview candidates and recoverable tooling. Retain and commit them as **preview checkpoints**, with the repairs and evidence below. This closes out the loose source changes; it does not approve either remaster's artwork or mark the remastering work finished.

No source/generated asset binaries are committed. The existing saved candidates, active catalog and all 17 active owner manifests remain unchanged by this closeout. No creative export, generation, broad library rebuild or live package publication was performed. No useful work was discarded or reverted.

## Departure scenery

The installed `nyc-f-remastered` family is build `4a96390deb16794ea7a2544a`, with 443 pins and 30 replacements: three retained Stillwell replacements and 27 scoped departure entries affecting 223 placements. The saved authoring candidate contains 184 locked files. Its two later signal entries append housings while retaining source signal materials and state bindings. Original route geometry, all 1,245 placement transforms, stops, operating signals, speed limits and other service fields match the original after normalizing documented identities, owner URLs and declared scenery substitutions.

The loose packaging and authoring tools referred to the retired public combined-library layout. Recovery tools now explicitly use the saved private combined-library archive. Browser tests select the canonical family/variant library. The candidate verifier checks pinned/confined dependency closure, attributes, triangle indices and retained source defects. Capture tools default to private evidence output rather than changing published preview files. Historical reports now distinguish their earlier candidate/build counts from the current snapshot.

Saved candidate approval remains `awaiting-user-visual-review`. A new foreground check rendered the actual 1145 m starting cab and a changed 1250 m inspection view without advancing or changing the simulation snapshot. The starting source cab remains unchanged. This is bounded rendered-view evidence, not a full GPU journey or approval of every replaced asset.

A cold foreground candidate load in that check reported `startupReadyMs: 109994` (about 110 seconds), 8,229 scene meshes and a later approximately 66 ms all-frame P95 at 1250 m. These are single diagnostic-run measurements on this machine, including the harness's sampling behavior, not a performance benchmark or release budget result. Startup performance needs work/review. The original capture harness incorrectly required several sub-250 ms frames; it now checks every-frame progress, page visibility and actual changed canvas hashes, and preserves failure evidence.

Earlier visual findings, including bright platform surfaces and restored-facade proportions, remain pending review. See [authoring](nyc-departure-authoring.md), [material provenance](nyc-departure-material-provenance.md), [packaging](nyc-departure-package.md) and [runtime evidence limits](nyc-departure-runtime.md).

## R46 dimensional cab

The installed `r46-remastered` family is build `2eee695b3f1ea5a8cc77784b`, with seven configurations and 570 pins. It was already installed before this audit. All seven train definitions, source panels, motor tables, formations and handling data match their source configurations after restoring train display identities and normalizing owner URLs. All 301 per-configuration audio asset comparisons match source bytes. Its exact 218 inherited route/train pairings remain available, including original and remastered routes.

The saved cab has ten pinned files, 125 meshes, 17,632 triangles and 26 controls per installed configuration. The publisher now validates source/saved pins before reading dependencies, rejects unsafe paths/symlinks and ambiguous identities or controls, preserves exact source compatibility, and supports temporary staging. Fixture tests cover deterministic output and preservation. The authoring tools record actual PNG dimensions/configuration counts and no longer claim exterior treatment that this cab candidate does not supply. Ordinary packaging consumes saved bytes and does not run creative authoring.

The existing cab resource diagnostic is retained: it reports instrument node rotation/visibility for runtime checks. This enables verification of actual loaded nodes as well as the pure control calculations. Its values do not demonstrate visual fidelity.

The foreground driving check exposed blank/black intended printed details on the current cab-number plate, timetable, legends and pressure-gauge numerals. These need saved-asset repair and visual review. The cab is source-inspired, not a measured reconstruction; fixed daylight illumination and previously disclosed native ATS/rain/wiper/damping limitations remain. Source exterior content and recordings are retained. See [R46 tooling and reproduction](../../tools/r46-remaster/README.md).

Saved approval remains `awaiting-runtime-and-user-review`. Mechanical/runtime checks do not change that record or establish visual/listening approval. Rebuilding the improved publisher into a private overlay changes explanatory metadata and its output build ID; it does not retroactively change the installed family.

## Verification

The independent canonical integrity check passed for 259 authored launches, 17 families, 80 variants and 11,011 pinned files (2,750,568,204 bytes). Counts are this audit's snapshot, not future test constants.

The original and remastered F routes each complete with both original and remastered R46 trains through ordinary-control core replays. All four complete the three stops in 15,355 ticks / 255.91666666666666 simulation seconds, with the same arrival errors. This is simulation completion evidence, distinct from a full rendered journey and listening review.

Focused departure checks passed: six geometry/signal tests, five packaging/placement-lock tests, strict scoped TypeScript, script syntax, and saved candidate integrity (30 entries, 184 files, 105,874 examined triangles). Existing source defects remain explicit: 372 degenerate triangles across both source/remastered variants and 140 normal/winding disagreements in each version of the imported curve mesh; no new defects are allowed.

Focused R46 checks passed: 29 publisher fixture tests plus 13 existing saved-control/source-runtime tests. Temporary installed-input overlays were verified without activation. Project build/typechecking and final browser outcomes are recorded in the final integration addendum below.

Private evidence is under `reference-content/closeout-2026-10-25/`: initial public-manifest hashes, semantic comparison, all four core replays, foreground departure views and R46 runtime diagnostics/screenshots. Historical failed attempts are retained separately from later successful checks. The active manifest hashes are checked again at the end to detect accidental publication.

## Final integration addendum

The final production build (including project TypeScript) and strict explicit authoring/publisher compilation pass. The full suite reports **354 passing tests and three failures**. The failures are the same stale live-content assertions seen before closeout: `tests/library-groups.test.ts` fixes the launch count at 256 (current: 259), `tests/train-compatibility.test.ts` assumes only the old A246 remaster pairing list, and `tests/library.test.ts` compares the current inventory against a dated migration snapshot. These tests were not weakened or rewritten as part of this content closeout. All new R46 publisher tests and focused departure tests pass. The three older inventory/baseline tests still need a separate maintenance pass.

The foreground bounded departure A/B run passes at 1191 × 716 for original and candidate views at 1145 and 1250 m. It verifies changed world canvases, identical simulation/cab/audio state, intact glow assignments and all 262 runtime saved-material diagnostics against hash-pinned glTF declarations: 245 lit authored materials and 17 exact retained source signal materials. This does not extend the new review to later stations or both historical capture sizes. Canonical desktop/mobile library selection, saved preview response, candidate notes and absence of page overflow also pass in a separate UI-only check.

The R46 foreground runtime check passes on `compatible:nyc-f:r46-remastered` and `compatible:nyc-f-remastered:r46-remastered`. It verifies all 26 loaded instrument nodes against source-calibrated controls, keyboard/mouse braking, protected boarding dwell, door closure/reopening, moving MPH digits/controller/pressure, service/emergency braking, and pause/resume. Emergency reset is checked only after the train stops, as required by the existing safety rules. The remastered route check covers loading and pause/resume; it is not a full rendered route drive. There are no page errors or failed resource requests in the successful run.

Earlier `failure.json`/screenshots remain separate files alongside the successful `results.json`/`views.json`. One failed harness attempt used the filtered fast-frame counter; another attempted emergency reset while still moving. Their corrected successful checks are the evidence above. Source physics and rendering behavior were not changed to make those assertions pass.

The final catalog SHA-256 remains `bfb85e208a6552a2a0db1981f84eca837c3f4193b060a56fc65f112c322d0adb`, and every active owner-manifest hash matches the initial audit snapshot. Saved assets remain local and ignored. The source/tooling areas are committed separately; art approval, the R46 printed-detail repair and departure startup optimization remain explicit future work.

Closeout work-area commits: `fa77548` (departure tooling/evidence) and `8b7cdde` (R46 preview tooling/runtime diagnostics).
