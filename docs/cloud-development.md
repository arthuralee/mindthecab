# Small checkout and cloud development

A fresh clone includes one repository-owned fictional railway and train under `fixtures/development/content/`. It uses the normal library, family packages, loader, scenery streaming, saved dimensional cab, simulation and audio. No local BVE downloads, private `reference-content/` files, hosting credentials or content CDN are required. Once Node/npm dependencies and Chromium are installed, the fixture runs without external network requests.

## Start and verify

Use the project's Node 22 environment (22.15.0 verified) and the committed npm lockfile:

```sh
npm ci
npx playwright install --with-deps --only-shell chromium
npm run dev:fixture
```

Open http://127.0.0.1:5173/ and select Play. If that port is occupied, stop your own server or run the underlying preview command with another port:

```sh
node --import tsx tools/content/preview.ts fixtures/development 5193 --isolated
```

Run the fast check independently; it starts and closes its own isolated server on an available port and uses Playwright's pinned headless Chromium. `BROWSER_EXECUTABLE` optionally selects an installed Chrome executable.

Each content preview owns a separate temporary Vite dependency cache, including fixture checks. Starting a preview must not overwrite the normal game's `node_modules/.vite` cache: that can leave its existing pages requesting incompatible shader chunks with `504 (Outdated Optimize Dep)`. Preview caches survive internal server restarts and are removed when the preview closes. `--cache-dir <directory>` instead retains an explicit cache; use an exclusive ignored directory. If an older preview already corrupted the running game's cache, restart that dev server and reload the affected page once.

The dependency optimizer also uses `chunk-[hash]` filenames. Dotted shader chunk names were flattened differently in Vite's metadata, so their imports lacked a version query and Chrome could retain wrappers that referenced an old dependency version. Keep optimizer filenames and metadata consistent; cache isolation alone does not repair those unversioned imports. The browser cache regression checks actual shader URLs and every metadata file binding.

```sh
npm run test:fixture
```

The check verifies every package hash and dependency, enforces a 128 KiB saved-library budget, and rebuilds the fixture in a temporary directory to check reproducibility. It drives the full three-stop service through fixed-step simulation using ordinary controls, with signal enforcement enabled, and requires every stop to be served. The browser check loads through the normal library/player and exercises door interlocks, acceleration, horn, working cab instruments, pause, terminal station jumping/dwell, tunnel lighting and scenery-window eviction. It rejects external requests, missing assets, runtime errors, audio decode errors and delivery failures. It saves screenshots and `report.json` under a fresh ignored `test-results/content-service-*/` directory. Full driving is a simulation test; the bounded browser check uses station navigation rather than waiting several minutes for a full real-time drive. These checks do not establish visual or listening acceptance.

`npm test`, `npm run typecheck` and `npm run build:hosted` remain broader code checks. The hosted build excludes the ignored local content library. A normal `npm run build` also works in a clean checkout, but does not select the fixture automatically and may copy a large installed `public/content/` tree on a content-authoring machine.

## Codex cloud environment

Select this repository in the Codex cloud environment setup. Set its install script to:

```sh
bash tools/cloud/setup.sh
```

This installs locked npm dependencies and only Chromium's headless shell (plus Linux system libraries), then runs typechecking and the fixture verification. Setup needs access to npm, Playwright browser downloads and the configured Linux package repositories; it does not fetch simulation content. No secrets are needed. The script fails on installation or verification errors.

Use these startup instructions for the environment's Start skill:

> From the repository root, start `npm run dev:fixture`. Wait until Vite reports its localhost URL, then check that `/content/catalog.json` returns the fixture catalog and `/` opens the normal service library. If port 5173 is already serving this fixture, reuse that server; otherwise choose another port with `node --import tsx tools/content/preview.ts fixtures/development <port> --isolated`. Run `npm run test:fixture` to verify changes; it owns and closes a separate test server. Keep screenshots/reports in `test-results/`. Stop preview servers you started when finished. Do not run import, remaster or production publication commands for application testing.

Publish the prepared environment after its cloud verification succeeds. Its dependencies/browser are environment cache data, not Git payloads. Repository preparation and a local clean-checkout test do not themselves create or verify the hosted cloud VM.

## Content and publication boundary

The fixture supplies its own complete isolated public root. Missing `/content/` resources return 404 instead of falling through to the installed local library. `public/content/`, the normal dev server, production catalogs and saved remasters are untouched. No fixture-specific behavior is added to `src/`.

This small owned fixture is the explicit exception to the repository's policy of leaving imported/generated content binaries uncommitted. Do not commit real BVE scenery, cabs, recordings or the full library. The fixture is an original functional test asset: simple solid geometry and synthesized tones, with no real train accuracy claim. Its 1,200 m fictional route has three stops at 40/600/1,100 m, a curve, grades, a 750–950 m tunnel, station-exit signals, and a two-car test EMU with live speed/brake needles and a door lamp. Sounds are test signals rather than realistic recordings.

Authored metadata and source inputs live in `fixtures/development-source/`. To maintain the saved package, edit those inputs or its offline authoring tool, generate into a **new** directory, review the result, then deliberately replace only `fixtures/development/content/`:

```sh
node --import tsx tools/fixtures/build.ts fixtures/development-source /tmp/new-development-fixture
node --import tsx tools/content/preview.ts /tmp/new-development-fixture 5193 --isolated
```

The authoring tool reuses shared track, train and glTF modules, writes source pins and package hashes, and refuses an existing destination. It never reads downloaded content or publishes to the installed library. Ordinary startup serves saved files and never generates artwork/audio. After changes, run `npm run test:fixture`; reproducibility and size checks require the committed package to match the authoring inputs. IDs, names and route-specific settings belong in that content/offline authoring layer.

Fixture sounds now use saved native 16-bit FLAC inputs under `fixtures/development-source/audio/`. `plan.json` pins their filenames/hashes. The Node-only builder regenerates each authored tone's PCM for an exact FLAC STREAMINFO/PCM-MD5 check, then copies the saved FLAC; changing tone parameters requires a deliberate media-authoring refresh first. Rebuilding/testing a checkout still needs no Python, FFmpeg, reference FLAC encoder or private content. The complete saved fixture is 79,368 bytes. Original `.wav` role names remain stable provenance/bindings, while HTTP delivery uses `.flac` and `audio/flac`.
