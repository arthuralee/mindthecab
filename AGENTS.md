# Project workflow

- Keep content data and rules out of application code. Route/train names, label translations, cities, coverage flags, source-specific capabilities and identity mappings belong in authored catalogs/packages or offline content tooling. Browser/runtime code must treat content IDs and source paths as opaque and consume explicit metadata. Never add route/train-specific switches, filename parsers or hardcoded checkpoints to render or operate imported content. Renaming content must require only a content metadata publication, not an application deployment. Generic schema handling and shared UI decoration remain application concerns.
- Read `docs/agent-handoff.md` for shared-workspace publication precautions and verification caveats; dated snapshots there are not a substitute for inspecting current files.
- Make a separate Git commit for each completed, verified work area. Keep each commit focused and describe its concrete outcome.
- Milestone 1's existing implementation checkpoint is acceptable; apply work-area commits to future implementation and feedback fixes.
- For creative route, cab, material or sound remastering, read `skills/remaster-route/SKILL.md`. Its bare paths are relative to the repository root. Remastering is content-only; runtime changes require separate explicit authorization under `docs/content-workflow.md#remastered-content`.
- Follow `docs/content-workflow.md` for import/playable-package/library and separate remaster publication contracts. Newly unsupported features require impact, can-run and core implementation cost evidence plus the user’s support-versus-limitation decision; do not silently degrade.

# Tool reuse and script cleanup

- Before writing conversion, remaster, preview, capture, audio-analysis or diagnostic scripts, read [the tool index](tools/README.md) and [the browser review guide](tests/browser/README.md). Reuse existing commands and shared modules; extend them when a useful capability is missing instead of copying them into a new task-specific script. Historical report commands may be retired; use the current guides and inspect the implementation.
- Retain new tooling only when it has a concrete future use or is required to maintain a saved package. Give it a descriptive purpose-based name under the appropriate `tools/` or `tests/` directory, accept explicit inputs instead of embedding task paths, document its use in the relevant guide, and verify it. Preserve source guards, publication boundaries and approval evidence when extracting shared logic.
- Before declaring a work area complete or making its completion commit, remove one-off scripts you created, including ignored scripts in `reference-content/` and temporary preview, experiment, repair, activation or capture launchers. Extract useful reusable behavior first and record consequential decisions/results in durable data or reports. Stop preview servers you started. Do not remove another agent's active work, required package publishers/recovery policies, saved assets, provenance, approvals, evidence or recovery backups as part of script cleanup.

# Small checkout verification

- For application work without private content, use `npm run dev:fixture` and `npm run test:fixture`; see `docs/cloud-development.md`. Install Playwright's pinned Chromium headless shell first. The fixture uses the ordinary catalog/player in an isolated public root.
- The tiny repository-owned fixture under `fixtures/development/` is intentionally tracked, including its small generated geometry/audio. Real imported content and the full library remain ignored. Maintain its saved inputs/hashes with `tools/fixtures/build.ts`; never add fixture-specific runtime branches.
