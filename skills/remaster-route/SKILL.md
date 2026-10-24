---
name: remaster-route
description: Creatively remaster this simulator's BVE route, cab, materials, or sound using supplied references and iterative in-game review, then save an approved asset package for the content builder.
---

# Remaster a route

Resolve bare paths below relative to the repository root (the directory containing `package.json`), and run commands there. Markdown links are relative to this skill file.

Read `docs/architecture-and-plan.md`, the current milestone plan, and the selected package's provenance and handoff. For the existing study, read `docs/reports/art-study-provenance.md` and `docs/reports/art-study-handoff.md`. User-supplied references and approved assets guide the work; distinguish conceptual appearance from factual signage, geography and train specifications.

Inspect the imported source and supplied images before choosing a representative target. Compare cab visibility, proportions, material scale, lighting and railway details in the actual game. Use image generation/editing for suitable bitmap materials or appearance studies; author geometry, exact signs and instruments directly. Retain source train recordings and motor-table character unless an authorized replacement has appropriate provenance and operating conditions.

Produce a candidate, load it in the game, and review fixed matching viewpoints plus motion through the sample. Inspect texture joins, transparency, interior face winding, repeated patterns, readable instruments, animated doors and resource costs. For sound, use the same replay in both modes, capture browser output, check clipping and loop joins, and obtain actual listening review. Objective waveform checks do not establish perceptual quality. Iterate on the candidate using observed problems and user feedback.

The creative process is agentic and may be nondeterministic. A prompt or transformation recipe is evidence, not the authoritative asset or a promise of reproducible regeneration. Save the reviewed package and its approval status. Record source and reference provenance, actual output dimensions and hashes, generation/editing tools and prompts where applicable, authored changes, unresolved limitations and review evidence. Do not label a new candidate approved merely because an earlier concept was approved.

Preserve stable source IDs and original assets. Keep simulation and audio state invariant when changing appearance. Keep train audio buffers independent of scenery disposal. Put source media, references, generated binaries and captures in the established ignored content/evidence locations; version the skill, configuration, builder and provenance. Feed the saved assets and explicit mappings into the existing content builder. Rebuilding packages from approved assets is mechanical; recreating approved art from scratch is not required. Validate missing/ambiguous targets, dependency integrity and asset hashes, and verify reimport retains upgrades.

Deliver the runnable candidate with before/after evidence, measured costs, known limitations and a clear approval record. Follow the milestone review gate before expanding scope.

For this repository's saved-package workflow, inspect [the authoring exporter](../../src/remaster/author.ts), [offline export command](../../tools/remaster/export.ts), [override validator](../../src/remaster/overrides.ts), [package builder](../../tools/remaster/build.ts), and [runtime manifest schema](../../src/content/remastered.ts) before modifying the package contract. The saved package under ignored `reference-content/remaster/approved/` contains station, near/later tunnel and cab glTF dependencies, `ranges.json` (placement and transitive source-dependency hashes) and `provenance.json`; `build:remaster` packages these into versioned runtime resources. The command name `export:remaster` exports the existing approved study; running it does not constitute user approval of newly authored art. Review the actual output and record any new approval separately.

For acoustic changes run [the matched browser replay](../../tests/browser/m3-audio.mjs) on the development server, [the held-announcement check](../../tests/browser/m3-audio-held.mjs), and [the objective analyzer](../../tests/browser/m3-audio-analyze.py) on its two WebM captures. Keep these audio runs separate from frame-time measurements.

Record the source study approval separately from the exported candidate's review status in saved `approval.json`. The exporter records reference image paths/hashes/dimensions, actual browser and tool versions, source hashes, exported output hashes/dimensions and evidence locations. Its initial candidate status is `awaiting-runtime-and-user-review`; packaging a preview is allowed in that state. A successful export or integrity check does not approve new art. Preserve the user's source-study approval, identify any conversion changes as candidates, and update the review record only when actual review evidence and the relevant approval exist. The legacy directory name `approved/` does not override this explicit status. Include `approval.json` in runtime delivery so a packaged candidate retains its provenance.
