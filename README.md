# Mind The Cab

[Mind The Cab](https://mindthecab.com/) is a browser train simulation built in TypeScript, with selected BVE content converted into a modern format. Remastering uses an iterative agentic authoring workflow; saved reviewed assets are packaged reproducibly for the browser.

The service library uses in-game route previews, with compact driving overlays and pause menus inspired by leading simulation interfaces. See [design references and scope](docs/reports/ui-redesign-direction.md).

The start page selects prepared route/train combinations from the generated content library. Original Island Line and Tsuen Wan Line services, the separate Island remaster, and the selected NYC F/R46 service share the same runtime. The current Island candidate covers the three-stop service; its original source-faithful and older bounded concept snapshots remain available as evidence. NYC remaster candidates declare their actual replacement coverage. Library availability, experimental compatibility and user presentation approval are separate states; inspect the current catalog and package reports rather than assuming every downloaded source is ready to drive. See [M4 content and player handoff](docs/reports/m4-content-player-handoff.md) and [F/R46 scope and verification](docs/reports/nyc-f-handoff.md).

Canonical packages are organized under `public/content/routes/<route-id>/` and `public/content/trains/<train-id>/`, selected through `/content/catalog.json`. Each owns all of its scenery or cab/audio assets; original and remastered copies remain independent. Remastered packages include `REMASTER.md` with source identity, coverage, remaining original content, review status and next steps.

The maintained [content workflow contract](docs/content-workflow.md) defines deterministic BVE import → playable original → shared library, followed by agentic remastering → separate packages in that same library. Newly unsupported features are surfaced with impact, whether the route can run, and core implementation scope/cost for the user’s decision.

All playable services consume the same [saved modern content format](docs/content-format.md). The selected RW and CSV source formats are converted offline; the browser never parses BVE route syntax or executes native train plugins. NYC saved remaster candidates retain their own scope and pending review records; see the current catalog and package reports.

The M2 Island/A246 checkpoint remains at `?demo=imported`; the M1 synthetic demo remains at `?demo=synthetic`. M3 visual/listening acceptance is still pending; Arthur authorized this M4 increment before being available to test it.

The old `?demo=imported` and `?look=remastered` checkpoint links now select the canonical original Island/A246 and separate Island remaster packages. Legacy procedural art-study assets and appearance toggles are archived and unavailable from the active public content tree; the dated [study handoff](docs/reports/art-study-handoff.md) and [M3 report](docs/reports/milestone-3-handoff.md) preserve their evidence. `?look=study` resolves to the playable original rather than regenerating the historical study.

The repository-owned [remastering skill](skills/remaster-route/SKILL.md) guides reference inspection, creative iteration and in-game review. The [tool index](tools/README.md) lists shared conversion/remaster commands and saved package publishers. The full Island publisher consumes its saved candidate; legacy three-stop build/migration commands retain archived package compatibility. Ordinary packaging never regenerates accepted artwork. Imported source and generated content remain uncommitted; the small repository-owned development fixture is the explicit exception.


The application uses `mindthecab` for code and storage identifiers. Existing player settings migrate automatically on the same browser origin. Historical reports retain the paths and provenance of their recorded builds.

The approved remastered MTR A246 is the sole A246 player offering. Its original package is privately archived; existing Island Line and Tsuen Wan service links now select the remastered train while retaining their routes and timetables.

## Fast development and cloud checkout

A fresh clone includes a tiny fictional train/route pair that uses the normal library and player. It needs no private BVE files or hosting access:

```sh
npm ci
npx playwright install --with-deps --only-shell chromium
npm run dev:fixture
```

Run `npm run test:fixture` for package integrity, deterministic three-stop driving and a bounded browser check with screenshots. See [cloud development](docs/cloud-development.md) for environment setup, evidence, content boundaries and fixture maintenance. Full imported content remains optional and ignored.

## Run the demo

Development was verified with Node 22.15.0 and npm 10.9.2. Players only need a desktop browser.

```sh
npm ci
npm run build:content -- "$HOME/Downloads/bve"
npm run build:remaster
npm run build:library
npm run verify:library
npm run dev
```

Content preparation requires the selected extracted library at `~/Downloads/bve`, exposed locally through `reference-content/library`, and the saved local remaster candidate. Create that symlink to your extracted source directory before building the library. `build:content`, `build:remaster` and `build:library` use private `reference-content/staging/public/content/` intermediates. `build:library` publishes canonical route/train packages and catalog; it never generates artwork. The active public tree contains only `catalog.json`, `routes/` and `trains/`. The first two content commands above are only needed to prepare that input or explicitly update it. Generated assets are ignored by Git; they are not distributed with this repository. See [the content report](docs/reports/m2-importer-assets.md) for provenance and diagnostics. Open [the development demo](http://127.0.0.1:5173/). For the production build:

```sh
npm run build
npm run preview -- --port 4173
```

Open [the production preview](http://127.0.0.1:4173/). These are local URLs; their corresponding server must be running. Select a route and train, then prepare the service. It opens paused with a driving guide. The service menu provides sound volume, display quality, signal enforcement, restart and return to the library; settings persist locally. Signal enforcement defaults to Off. Enable it in Menu → Settings for automatic emergency braking at restrictive signals. Signals and warnings remain visible when off; an emergency already triggered still requires the usual safety reset at rest. No Mono, .NET or OpenBVE installation is needed to play.

The F content build also requires the pinned OpenBVE checkout at `reference-content/OpenBVE` for its audited missing-background substitute; see [F packaging](docs/reports/nyc-f-packaging.md). This is a build-time asset dependency, not a native runtime requirement.

## Drive

Open **Stations** in the HUD or service menu to pause and choose a station. Selecting one jumps to an on-time, stopped arrival with brakes applied and doors open; earlier stops count as served and the selected station's boarding countdown starts normally. You can jump forward, backward or to the terminus.

Enter the cab to enable audio. Keep the doors open until the boarding countdown finishes (30 seconds at Coney Island). Close them with **O**, release the brake with **C**, and increase power with **D**. **A** decreases power. **C** coasts by releasing both power and brake. **K** increases braking and **J** releases it; **E** applies emergency braking, and **Q** resets safety once stopped. **H** sounds the horn, **Space** pauses/resumes and **R** resets. All controls also have on-screen buttons.

Stop within 5 metres of each destination marker, then open the doors for the required dwell. Departure is held until dwell and the timetable permit it. Travel is forward-only: reset if you overshoot the stopping area. The Developer panel's **Run assisted service** issues ordinary controls through the same physics and completes these short services in approximately 235–307 simulated seconds, depending on the route and train. **Restrictive signal training** selects a separate authored scenario; it does not claim to reproduce historical Island Line signalling.

The internal package compatibility reports explain deliberate differences; legacy checkpoints also retain a Comparison panel. Imported motor tables drive train audio; available rolling, door, horn, brake/air and route cues use original recordings. Missing source cues and optional sounds are reported in the content compatibility notes. Perceptual quality remains subject to listening review. Original services load the selected slice together; the M3 candidate loads and unloads scenery on approach and holds the train, timetable and audio clock when required scenery is unavailable.

See [content organization and verification](docs/reports/content-organization.md) for the migrated package tree, current checks and pending downloaded inventory.

## Verification

```sh
npm run typecheck
npm test
npm run build
```

Browser checks run against a running local server and an installed Chrome executable. On macOS, the default executable is Google Chrome in Applications; other hosts can set `BROWSER_EXECUTABLE`.

```sh
BASE_URL=http://127.0.0.1:5173 node tests/browser/library-selection.mjs
BASE_URL=http://127.0.0.1:5173 node tests/browser/player-startup.mjs
BASE_URL=http://127.0.0.1:5173 node tests/browser/station-jump.mjs
```

Feature regressions and service-selectable visual/audio tools are documented in [tests/browser/README.md](tests/browser/README.md). Tests use isolated browser contexts and never attach to personal browser tabs. Screenshots/audio remain under ignored `reference-content/`. Audio captures and performance measurements run separately; audio capture requires the development server. Actual visual/listening acceptance is separate from automated checks.

The [script audit](docs/reports/script-tooling-audit.md) records retired checkpoint scripts and retained tooling. Historical milestone reports describe archived commands and evidence.

[M4 content and player handoff](docs/reports/m4-content-player-handoff.md) · [Content compatibility](docs/reports/m4-content-library.md) · [Player experience](docs/reports/m4-player-experience.md)

[Milestone 1 handoff and test script](docs/reports/milestone-1-handoff.md)

[Milestone 2 handoff and review script](docs/reports/milestone-2-handoff.md) · [Train/reference evidence](docs/reports/m2-train-operations.md) · [Native reference setup](docs/reports/m2-reference-execution.md)

## Plan

- [Architecture and delivery plan](docs/architecture-and-plan.md)
- [Milestone 1 — Synthetic driving prototype](docs/milestones/01-synthetic-driving.md)
- [Milestone 2 — Imported playable service](docs/milestones/02-imported-service.md)
- [Milestone 3 — Remastered route and streamed delivery](docs/milestones/03-remastering-and-delivery.md)
- [Milestone 4 — Polished short route release](docs/milestones/04-short-route-release.md)

Every milestone ends with agent verification, a progress report, and a runnable demo. Implementation pauses for Arthur to test and provide feedback before proceeding to the next milestone. Verification claims are recorded in the reports; uncompleted milestones remain plans.
