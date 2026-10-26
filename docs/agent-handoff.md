# Agent handoff and operational notes

Recorded 25 October 2026 after the representative route visual audit. This captures conversation context and practical lessons that supplement the durable [content workflow](content-workflow.md), [format](content-format.md), [remastering skill](../skills/remaster-route/SKILL.md) and [audit report](reports/route-visual-audit.md). Inspect the current catalog, code and reports before acting: other agents may have published more content since this snapshot.

## User preferences to retain

- Continue implementation in the main agent; delegation is optional only when requested. Commit each completed, verified work area separately. Do not commit source, converted or generated asset binaries.
- Milestones end with a runnable demo, a progress report and user testing/feedback before continuing to the next milestone. A successful automated check is not user acceptance of the visuals or sound.
- Aim for visible improvements from the normal cab camera. A modest first pass replacing conspicuously low-resolution textures can be enough; avoid exhaustive asset-by-asset remastering before demonstrating useful progress. Original artwork remains the source of truth; photos guide improved detail rather than replacing route identity. Sound is an important part of the simulation and needs listening review as well as mechanical checks.
- The selection model is route group → variant, with `[Remastered]` variants alongside originals, followed by train/configuration selection. Do not introduce an extra original/remastered selection level or appearance toggle. Physical package ownership and duplication rules are documented separately in the content workflow.
- The game may use black bars rather than adapting every cab and control to every window shape. The implemented frame supports 4:3–16:9 and scales the world, cab and HUD together; the library remains responsive.
- HUDs should obscure as little scenery as possible: use translucent backgrounds, content-sized modules and compact spacing. Stack and center speed above its limit, keep source marker cards below that module, draw the stop alignment guide directly over the game without a panel or circular marker, and keep Menu/Controls over the full-width thin top bar.
- Player-facing route, service, train and station labels omit `.rw`/`.csv` filename suffixes through the shared display-name formatter. Preserve original filenames in source paths, package data and internal diagnostics.
- Arthur accepted the remastered A246 and requested retirement of the original on 25 October 2026. The sole player offering is `a246-remastered`; preserve all its route pairings and legacy service links. The original two-variant `a246` family is privately archived under `reference-content/train-retirements/`; source imports remain inputs, not a reason to restore the original selection.
- Missing/malformed art and audio recovery and the requested cab fixes were authorized. Keep limitations explicit. Newly unsupported operational behavior still needs the impact, can-run assessment and implementation-cost evidence described in the content workflow; do not silently claim support.

- Arthur accepted the full supplied Island Line remaster on 25 October 2026 and requested retirement of the other Island route variants. The sole player route is `island-line-full-remastered` (0–7900 m to Quarry Bay), with `island-line-full-remastered-a246-remastered` as default. Three original/shortened route IDs and four old launches are retired by `tools/content/routeRetirements.ts`. Retain train owners used by other lines. The partial recovery archive is `reference-content/route-retirements/island-line/original-public/`; it contains only the two former Island owners and the old catalog, not a complete public tree. Full-line publication reads original source evidence from this archive without restoring retired player offerings.

## Working alongside other agents

The user has independent remastering work running in the same repository. Inspect Git status and the live content inventory before editing, staging or publishing. Preserve unrelated edits, untracked reports and newly published families. Stage only files belonging to the completed work area.

A private staging tree can become stale while another agent adds content. Before activation, reconcile the latest catalog and unaffected families, verify dependency closure and compare live manifest/catalog hashes against the reconciliation snapshot. If the live state changed, reconcile again. Prefer replacing only the verified affected families when the catalog does not need changing; retain a recoverable backup and record the activation. Never overwrite a newer live tree with an older complete-looking stage. A catalog change requires its own reconciliation and verification.

For cab-only corrections, prefer a scoped train-family publication over reconverting or republishing every route/train pairing. Preserve scenario, geometry, stops, signals, physics and source audio unless the task explicitly changes them. Asset integrity checks and semantic comparisons serve different purposes; both were used for the visual audit.

## Recovery and preview lessons

- Historical saved normalized routes can restore the old static background selection when republished. Apply `tools/content/repair-backgrounds.ts` to the private staged public root after that publication and before verification/activation, as described in [background recovery](reports/source-background-recovery.md). Fresh route conversion preserves background events. Preserve authored night/tunnel backgrounds; the missing NYC sky substitute is disclosed compatibility content, not authentic NYC scenery.
- Animated source-cab recovery and curated A279 integration are described in [cab recovery](reports/source-cab-recovery.md); the curated helper is `tools/content/recoverSourceCab.ts`. K-Train pane repair lives in `tools/content/repairSourcePane.ts` and the importer uses `src/import/sourceImageRecovery.ts`. These are narrow source recoveries, not permission to key every blue or green pixel transparent. Some NYC green roofs are intentionally opaque geometry.
- A hidden browser preview can stop simulation/world rendering while its DOM still changes. A reference selector changing text is not evidence that the screenshot shows the requested distance. Use a visible preview and confirm scene movement before collecting location-specific evidence.
- If a Vite preview ignores public-file watches, restart it after publishing new hashed assets. Otherwise its cached public-file index can return the application HTML for a newly created glTF URL. Check the response and file/pin before diagnosing that as corrupt geometry.
- During concurrent editing, an isolated preview with HMR disabled and generated-content paths excluded from watching avoids session resets. Use an available port and stop only the server you started. The audit's private port 4189 preview was stopped after delivery; it is not a persistent demo endpoint.
- Representative loader checks, hash verification, browser screenshots, full-route driving and listening acceptance are distinct evidence. A279 needles were observed live; K-Train pressure artwork remains source-authored static. Native ATS, damping and other limitations remain in the cab report. Do not turn those bounded checks into a claim that every variant was extensively tested.

## Local evidence snapshot and restore cautions

The visual audit delivered fixes to seven original families: routes `island-line`, `nyc-f`, `kwun-tong`, `tsuen-wan`, `tseung-kwan-o`, and trains `a279`, `tseung-kwan-o-k-train`. It preserved the catalog and concurrent remastered/new families. Final verification at that checkpoint covered 256 launches, 14 families, 75 variants and 9,913 pinned files; 284 fast tests, typechecking and the production build passed. These are dated evidence counts, not expected constants for future tests.

Ignored local evidence under `reference-content/visual-audit/` includes:

- `activation.json` and `live-remaster-reconciliation.json`: scoped delivery and reconciliation records.
- `original-content/`: backups of **only the seven affected families**, not a complete previous `public/content` tree. Restore only deliberately selected owners after comparing current state.
- The private staged tree is **partial after activation**, because the affected folders were moved into the live tree. Do not serve or copy it over live content as though it were a complete package library.
- `cab-stage-reports/narrow-publication.json`: supersedes the earlier broad staging result that temporarily reported 217 launches and six pending records. Those records concerned already-authorized recovery disclosures; they are not current blockers.
- `ktrain-source-final.png` and `ktrain-bounded-root-final.png`: final representative cab evidence. Attempted hidden-preview reference captures have the limitations recorded in the [audit report](reports/route-visual-audit.md); the southbound 11200 m view is not an outdoor-sky check.

These private files and screenshots are intentionally uncommitted. Their absence on another checkout means the evidence or backup must be recovered separately, not that the historical operation should be rerun blindly.
