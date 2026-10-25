# Browser train simulator

A browser train simulation built in TypeScript, with selected BVE content converted into a modern format. Remastering uses an iterative agentic authoring workflow; saved reviewed assets are packaged reproducibly for the browser.

The service library uses in-game route previews, with compact driving overlays and pause menus inspired by leading simulation interfaces. See [design references and scope](docs/reports/ui-redesign-direction.md).

The start page offers original Island Line and Tsuen Wan Line services with A246 or A279–A262, a separate **Island Line — Remastered** route with **A246 — Remastered cab**, and **NYC Subway F / R46** from Coney Island to Neptune Avenue. The remastered Island route covers the same three-stop journey, with upgraded scenery at 390–870 m and original scenery beyond it. It has its own route/train identities, manifests and copied assets; selecting it does not toggle the original package's appearance. These are six prepared combinations, not unrestricted BVE compatibility. See [M4 content and player handoff](docs/reports/m4-content-player-handoff.md) and [F/R46 scope and verification](docs/reports/nyc-f-handoff.md).

All playable services consume the same [saved modern content format](docs/content-format.md). The selected RW and CSV source formats are converted offline; the browser never parses BVE route syntax or executes native train plugins. The side agent's NYC visual remaster remains a separate candidate, pending integration and review.

The M2 Island/A246 checkpoint remains at `?demo=imported`; the M1 synthetic demo remains at `?demo=synthetic`. M3 visual/listening acceptance is still pending; Arthur authorized this M4 increment before being available to test it.

A separate pre-M3 [playable art study](http://127.0.0.1:4173/?look=study) explores a dimensional cab and a reference-inspired platform/tunnel from chainage 400–850 m. Use **Original / Art study** to compare the same route camera and simulation state. The root URL opens the service library. This study is a bounded art-direction experiment, not completion of M3 or a historically surveyed station reconstruction. See [the study handoff](docs/reports/art-study-handoff.md) and [asset provenance](docs/reports/art-study-provenance.md).

The [separate remastered service](http://127.0.0.1:4173/?service=island-line-remastered-a246-remastered) loads saved glTF assets, streams scenery chunks, and uses the revised train acoustics. The older [M3 comparison checkpoint](http://127.0.0.1:4173/?look=remastered) retains **Original / Remastered** switching for matching-state review. See [M3 progress and review](docs/reports/milestone-3-handoff.md), [saved-content evidence](docs/reports/m3-content.md), and [audio evidence](docs/reports/m3-audio-review.md). Three representative platform screen-door bays have sliding leaves; the candidate still awaits user visual/listening review.

The repository-owned [remastering skill](skills/remaster-route/SKILL.md) guides reference inspection, creative iteration and in-game review. It does not regenerate accepted art during ordinary builds. With the saved local export available, run `REMASTER_APPROVED_DIRECTORY=reference-content/remaster/candidates/psd-v1 npm run build:remaster` and `npm run verify:remaster` before the production build. Omitting that directory selects the earlier saved static-door export. `npm run export:remaster` is a separate, explicit authoring step requiring the development server and local reference assets; see [authoring and packaging commands](tools/remaster/README.md). Neither original nor generated content is committed.

## Run the demo

Development was verified with Node 22.15.0 and npm 10.9.2. Players only need a desktop browser.

```sh
npm ci
npm run build:content -- "$HOME/Downloads/bve"
REMASTER_APPROVED_DIRECTORY=reference-content/remaster/candidates/psd-v1 npm run build:remaster
npm run build:library
npm run verify:library
npm run dev
```

Content preparation requires the selected extracted library at `~/Downloads/bve`, exposed locally through `reference-content/library`, and the saved local remaster candidate. Create that symlink to your extracted source directory before building the library. `build:library` mechanically copies the published remaster into its independent route/train package; it never generates artwork. The first two content commands above are only needed to prepare that input or explicitly update it. Generated assets are ignored by Git; they are not distributed with this repository. See [the content report](docs/reports/m2-importer-assets.md) for provenance and diagnostics. Open [the development demo](http://127.0.0.1:5173/). For the production build:

```sh
npm run build
npm run preview -- --port 4173
```

Open [the production preview](http://127.0.0.1:4173/). These are local URLs; their corresponding server must be running. Select a route and train, then prepare the service. It opens paused with a driving guide. The service menu provides sound volume, display quality, restart and return to the library; settings persist locally. No Mono, .NET or OpenBVE installation is needed to play.

The F content build also requires the pinned OpenBVE checkout at `reference-content/OpenBVE` for its audited missing-background substitute; see [F packaging](docs/reports/nyc-f-packaging.md). This is a build-time asset dependency, not a native runtime requirement.

## Drive

Enter the cab to enable audio. Keep the doors open until the boarding countdown finishes (30 seconds at Coney Island). Close them with **O**, release the brake with **C**, and increase power with **D**. **A** decreases power. **C** coasts by releasing both power and brake. **K** increases braking and **J** releases it; **E** applies emergency braking, and **Q** resets safety once stopped. **H** sounds the horn, **Space** pauses/resumes and **R** resets. All controls also have on-screen buttons.

Stop within 5 metres of each destination marker, then open the doors for the required dwell. Departure is held until dwell and the timetable permit it. Travel is forward-only: reset if you overshoot the stopping area. The Developer panel's **Run assisted service** issues ordinary controls through the same physics and completes these short services in approximately 235–307 simulated seconds, depending on the route and train. **Restrictive signal training** selects a separate authored scenario; it does not claim to reproduce historical Island Line signalling.

The library’s **Compatibility notes** explain deliberate differences; legacy checkpoints also retain a Comparison panel. Imported motor tables drive train audio; available rolling, door, horn, brake/air and route cues use original recordings. Missing source cues and optional sounds are reported in the content compatibility notes. Perceptual quality remains subject to listening review. Original services load the selected slice together; the M3 candidate loads and unloads scenery on approach and holds the train, timetable and audio clock when required scenery is unavailable.

## Verification

```sh
npm run typecheck
npm test
npm run build
```

Browser checks run against a running local server and an installed Chrome executable. On macOS, the default executable is Google Chrome in Applications; other hosts can set `BROWSER_EXECUTABLE`.

```sh
BASE_URL=http://127.0.0.1:4173 EVIDENCE_DIR=reference-content/evidence/m2-browser/normal node tests/browser/m2-verify.mjs
BASE_URL=http://127.0.0.1:4173 TRAINING=1 EVIDENCE_DIR=reference-content/evidence/m2-browser/training node tests/browser/m2-verify.mjs
```

Each check runs a full service; `SMOKE_ONLY=1` runs only the shorter interaction checks. Tests use isolated browser contexts and never attach to personal browser tabs. Screenshots and audio containing original content remain under ignored `reference-content/`.

Run the smaller visual-study checks with `node tests/browser/art-study.mjs`. The optional generated concrete color texture is local at `public/content/art-study/materials/concrete-v1.png`, separately from the imported Island Line package. The study has a procedural concrete fallback when that private asset is unavailable; the recorded visual verification checks the generated file actually loads. It is not included in Git.

M3 has separate functional (`tests/browser/m3-delivery.mjs`), throttled production performance (`tests/browser/m3-performance.mjs`) and matched audio (`tests/browser/m3-audio.mjs`) checks. Run audio and performance measurements separately; the audio authoring harness uses the development server. The M3 report records the exact tested candidate, budgets and remaining review items.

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
