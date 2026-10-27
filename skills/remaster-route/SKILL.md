---
name: remaster-route
description: Remaster this simulator's BVE route, train, cab, material or sound assets through offline authoring and in-game review, then publish saved content through the existing library.
---

# Remaster routes and trains

Bare paths are relative to the repository root; Markdown links are relative to this file.

Read the [content workflow](../../docs/content-workflow.md), the selected package's provenance, `IMPORT-REPORT.md`/`.json` and `REMASTER.md`, and the [handoff](../../docs/agent-handoff.md) before publication. Consult the [format](../../docs/content-format.md) for package fields and the current milestone for its review gate. Historical studies are references, not authority over the current source layout or workflow.

**Remastering is content-only.** Work on saved assets, existing package fields and offline tooling. Do not edit `src/` as part of a remaster. If an existing shared capability is insufficient, follow the workflow's [unsupported-feature decision](../../docs/content-workflow.md#unsupported-features-and-user-decisions) before separately scoped, explicitly authorized core work. The full boundary is maintained under [Remastered content](../../docs/content-workflow.md#remastered-content).

## Choose and author the improvement

Start from an explicitly selected playable original family and service/train variant. Inspect its geometry, artwork and supplied references in the game before choosing a target. Compare cab visibility, proportions, material scale, lighting and railway details from the normal driving camera.

Before accepting inherited missing scenery/media as a limitation, run the saved-source dependency preflight described in [bulk tooling](../../tools/bulk/README.md): `npm run bulk:check-dependencies -- --route <source-route-id>`. Missing files may actually be stale folder references; check the package-scoped candidate paths, hashes and usage evidence before omitting them. A unique basename is a candidate, not proof of identity. Review the source piece, save an explicit package/path/target-hash mapping in `tools/bulk/source-path-recoveries.json`, and reuse that decision on later imports. Do not search other packages or silently pick one of several matches. Repair used dependencies through conversion or source-bound saved remaster recovery, then verify retained placement poses and matching views. Unused declarations are informational; old reports without usage/audit evidence require re-auditing before republishing, rather than reusing broad scenery-omission approval. Existing approved absence/malformed-resource policies still apply when no supplied recovery candidate exists.

Use an 80/20 approach: prioritize visible screen area, time in view and salience, including station dwell. Passing speed alone does not make a large bright surface unimportant. Start with composition, depth, broad surfaces, conspicuously low-resolution imagery and repetition. Review a small representative change in motion and at a stop before expanding; do not inventory, research or upscale every texture first.

Prefer inexpensive treatments where they read convincingly: filtering, restrained resampling, material adjustments, tiling/detail maps, a few decals, baked shading, light cards, silhouettes and simple geometry at important edges. Preserve sharp instruments and operational signs. Higher pixel dimensions alone do not establish quality. Cache image treatments by source hash plus recipe/tool version and reuse policies across families; investigate exceptions that introduce a different visible problem. Stop refining details that no longer improve the driving view.

Preserve track alignment, platform side, station envelope, screen-door position, junctions, characteristic colours, names and distinctive artwork unless the user requests a redesign. Check these against matching original views and account for BVE/glTF handedness. This is a layout/identity check, not a survey. Photos guide atmosphere without overriding the source railway. Station imagery can be redrawn or simplified; retain original artwork as a fallback where no better treatment has been reviewed. Incidental advertising, passengers and generic materials need convincing treatments rather than exact historical replicas. Record consequential factual corrections separately.

Use image generation/editing for suitable bitmap materials or appearance studies; author geometry, exact signs and instruments directly. Retain source recordings and motor-table character unless an authorized replacement has suitable provenance and operating conditions. Bake static geometry, image, material and audio treatments into saved outputs. Express moving doors, instruments and environmental response through existing shared package bindings.

## Review and save

Load the candidate in the game and compare fixed matching viewpoints plus motion. Check texture joins, transparency, face winding, repetition, readable instruments, door motion and resource costs. For broader coverage, validate source mappings mechanically and spot-check representative station families and tunnel transitions at matching chainage, camera and cab visibility. Add checks for different geometry or new failure modes; do not require a manual pass over every station. Correct layout drift before extending a sample. State inherited low-resolution artwork and static or approximate hardware honestly.

For acoustic changes, select explicit service IDs and fresh evidence paths as described in the [browser guide](../../tests/browser/README.md), then run the [matched browser replay](../../tests/browser/capture-service-audio.mjs), [held-announcement check](../../tests/browser/audio-delivery-hold.mjs) and [objective analyzer](../../tools/audio/analyze-captures.py). Keep audio captures separate from frame-time measurements. Check clipping and loop joins, then obtain actual listening review; waveform checks do not establish perceptual quality.

Saved output files are authoritative; prompts and recipes explain provenance rather than promise reproducible regeneration. Save source/reference hashes, actual output dimensions/hashes, tools and versions, prompts when applicable, mappings, coverage, limitations and evidence. Preserve source-study approval separately from each new candidate's status. An export, successful verification or a directory named `approved/` does not approve new art. Preview packaging may retain `awaiting-runtime-and-user-review`; update approval only from actual review evidence and authorization. Retain `approval.json` with the packaged evidence.

Keep source media, generated binaries and captures in the established ignored content/evidence locations. Version tooling, configuration and provenance. Keep simulation state and source handling unchanged when changing appearance, and keep train audio independent of scenery residency.

## Publish and verify

Use the workflow's existing family publication contract: retain the original, publish a self-contained sibling, reuse an unchanged train and include unchanged continuation in a partial remaster. Packaging consumes saved files and explicit source-bound mappings; it never regenerates missing art. Reject changed, missing or ambiguous targets and verify reimport retains upgrades.

Before editing a shared asset, identify all referencing variants and transitive dependencies. A shared edit affects them all; review representative affected variants and record that scope. For a variant-specific treatment, copy the asset and retarget only that variant, including intermediate dependency documents. Publish changed bytes at new hash URLs rather than overwriting immutable assets.

Train remasters retain their source configurations' route compatibility. Declare exact source IDs in `remasterOfTrainIds` and the deterministic publisher. Verify inherited pairings mechanically, then check a representative original route and an existing remastered route when available for cab rendering, instruments, controls and sound. Shared family names alone do not prove compatibility; an operating-system or formation change needs the user's decision.

Preserve family and per-variant import/remaster evidence according to the workflow. `REMASTER.md` must make source/variant identities, affected assets, actual coverage, unchanged content, status, limitations and next steps clear. Reuse authorized recovery decisions within their recorded scope; do not silently introduce a new omission or substitute.

Before delivery, inspect the diff for runtime edits or new appearance modes, verify the candidate launches through ordinary library selection, and confirm each treatment comes from saved assets or supported package data. Deliver before/after evidence, measured costs and outstanding review needs; follow the milestone gate before expanding scope.

## Island tooling

For this existing specialized pipeline, use the [tooling guide](../../tools/remaster/README.md). It identifies current saved inputs, publication/migration commands and archived study prerequisites. Do not assume its authoring commands remaster arbitrary routes. The [migration report](../../docs/reports/shared-route-runtime.md) records the removal of the old special runtime; its implementation is not permission to modify the engine during future remasters.
