# Start here: cloud and small checkouts

For application work in a cloud environment or fresh clone, use the checked-in development fixture by default. It is a complete, small fictional train/route pair loaded by the normal catalog and player. Private BVE downloads, `reference-content/`, `public/content/`, hosting credentials and a content CDN are not required; their absence is expected.

Run commands from the repository root with Node 22 (22.15.0 verified). Use **npm and `package-lock.json`** for this workflow.

| Task | Command |
| --- | --- |
| Prepare a fresh environment | `bash tools/cloud/setup.sh` |
| Start the playable fixture | `npm run dev:fixture` |
| Fast package, driving and browser verification | `npm run test:fixture` |
| Typecheck application changes | `npm run typecheck` |
| Broader regression coverage | `npm test` |
| Check the production app build without copying the full local library | `npm run build:hosted` |

- The cloud install script installs locked dependencies and Playwright's pinned Chromium headless shell, then typechecks and verifies the fixture. Reuse a prepared environment; rerun setup when dependencies/browser installation need refreshing. No content preparation is needed.
- The fixture server normally runs at `http://127.0.0.1:5173/`. Wait for Vite's ready URL, check that `/content/catalog.json` returns JSON, then open `/` and select Play. Reuse an existing fixture server when appropriate. If its port is occupied by another service, choose a free port with `node --import tsx tools/content/preview.ts fixtures/development <port> --isolated`; do not stop another agent's server.
- `test:fixture` starts and closes its own isolated server/browser, so it needs no running dev server. It uses bundled Chromium on Linux/macOS; `BROWSER_EXECUTABLE` is an optional explicit override. If Chromium is missing, install it with `npx playwright install --with-deps --only-shell chromium`.
- For application changes, run the fast fixture check and typechecking, plus relevant regression tests. Use the broader suite/build when the change warrants them. The browser check saves screenshots and `report.json` in a fresh ignored `test-results/content-service-*/` directory. Inspect screenshots for visual changes; report which checks ran and any remaining limitations. Full driving is checked by fixed-step simulation; the bounded browser check uses station navigation and does not establish visual/listening acceptance.
- Keep ordinary application testing on this isolated content root. Do not run import, remaster, full-library build or hosting publication commands to make a fresh checkout playable. Content-specific tasks follow the workflows below and may need separately supplied private inputs.
- The tiny repository-owned fixture under `fixtures/development/` is intentionally tracked, including its small generated geometry/audio. Real imported content and the full library remain ignored. Maintain fixture inputs/hashes with `tools/fixtures/build.ts` and the procedure in [cloud development](docs/cloud-development.md); never add fixture-specific runtime branches.
- Stop preview servers you started when finished; retain useful evidence under `test-results/` and keep generated test output out of commits.

# Project workflow

- Keep content data and rules out of application code. Route/train names, label translations, cities, coverage flags, source-specific capabilities and identity mappings belong in authored catalogs/packages or offline content tooling. Browser/runtime code must treat content IDs and source paths as opaque and consume explicit metadata. Never add route/train-specific switches, filename parsers or hardcoded checkpoints to render or operate imported content. Renaming content must require only a content metadata publication, not an application deployment. Generic schema handling and shared UI decoration remain application concerns.
- Read `docs/agent-handoff.md` for shared-workspace publication precautions and verification caveats; dated snapshots there are not a substitute for inspecting current files.
- Make a separate Git commit for each completed, verified work area. Keep each commit focused and describe its concrete outcome.
- Milestone 1's existing implementation checkpoint is acceptable; apply work-area commits to future implementation and feedback fixes.
- For creative route, cab, material or sound remastering, read `skills/remaster-route/SKILL.md`. Its bare paths are relative to the repository root. Remastering is content-only; runtime changes require separate explicit authorization under `docs/content-workflow.md#remastered-content`.
- For building an original route or train from scratch, read `skills/author-route/SKILL.md`; it covers reference research, early driving review, photographic assets and recorded sound through the existing content system.
- Follow `docs/content-workflow.md` for import/playable-package/library and separate remaster publication contracts. Newly unsupported features require impact, can-run and core implementation cost evidence plus the user’s support-versus-limitation decision; do not silently degrade.

# Tool reuse and script cleanup

- Before writing conversion, remaster, preview, capture, audio-analysis or diagnostic scripts, read [the tool index](tools/README.md) and [the browser review guide](tests/browser/README.md). Reuse existing commands and shared modules; extend them when a useful capability is missing instead of copying them into a new task-specific script. Historical report commands may be retired; use the current guides and inspect the implementation.
- Retain new tooling only when it has a concrete future use or is required to maintain a saved package. Give it a descriptive purpose-based name under the appropriate `tools/` or `tests/` directory, accept explicit inputs instead of embedding task paths, document its use in the relevant guide, and verify it. Preserve source guards, publication boundaries and approval evidence when extracting shared logic.
- Before declaring a work area complete or making its completion commit, remove one-off scripts you created, including ignored scripts in `reference-content/` and temporary preview, experiment, repair, activation or capture launchers. Extract useful reusable behavior first and record consequential decisions/results in durable data or reports. Stop preview servers you started. Do not remove another agent's active work, required package publishers/recovery policies, saved assets, provenance, approvals, evidence or recovery backups as part of script cleanup.
