# Browser train simulator

A browser train simulation built in TypeScript, with selected BVE content converted into a modern format. Remastering uses an iterative agentic authoring workflow; saved reviewed assets are packaged reproducibly for the browser.

Milestone 2 imports the Island Line from Sheung Wan through Central to Admiralty with the A246 train, original cab and sounds. It is a private compatibility baseline; visual remastering is Milestone 3. User review and listening acceptance are required before proceeding. The M1 synthetic demo remains available at `?demo=synthetic`.

A separate pre-M3 [playable art study](http://127.0.0.1:4173/?look=study) explores a dimensional cab and a reference-inspired platform/tunnel from chainage 400–850 m. Use **Original / Art study** to compare the same route camera and simulation state. The normal root URL retains the original M2 presentation. This study is a bounded art-direction experiment, not completion of M3 or a historically surveyed station reconstruction. See [the study handoff](docs/reports/art-study-handoff.md) and [asset provenance](docs/reports/art-study-provenance.md).

The [M3 candidate](http://127.0.0.1:4173/?look=remastered) loads saved glTF assets, streams scenery chunks, and adds revised train acoustics. Its remastered sample covers 390–870 m; original scenery continues beyond it. **Original / Remastered** compares the same operational state. See [M3 progress and review](docs/reports/milestone-3-handoff.md), [saved-content evidence](docs/reports/m3-content.md), and [audio evidence](docs/reports/m3-audio-review.md). Three representative platform screen-door bays now have sliding leaves; the candidate awaits user visual/listening review.

The repository-owned [remastering skill](skills/remaster-route/SKILL.md) guides reference inspection, creative iteration and in-game review. It does not regenerate accepted art during ordinary builds. With the saved local export available, run `REMASTER_APPROVED_DIRECTORY=reference-content/remaster/candidates/psd-v1 npm run build:remaster` and `npm run verify:remaster` before the production build. Omitting that directory selects the earlier saved static-door export. `npm run export:remaster` is a separate, explicit authoring step requiring the development server and local reference assets; see [authoring and packaging commands](tools/remaster/README.md). Neither original nor generated content is committed.

## Run the demo

Development was verified with Node 22.15.0 and npm 10.9.2. Players only need a desktop browser.

```sh
npm ci
npm run build:content
npm run verify:content
npm run dev
```

Content preparation requires the selected extracted library at `~/Downloads/bve`, exposed locally through `reference-content/library`. Without that link, run `npm run build:content -- "$HOME/Downloads/bve"` instead. Generated assets are ignored by Git; they are not distributed with this repository. See [the content report](docs/reports/m2-importer-assets.md) for provenance and diagnostics. Open [the development demo](http://127.0.0.1:5173/). For the production build:

```sh
npm run build
npm run preview -- --port 4173
```

Open [the production preview](http://127.0.0.1:4173/). These are local URLs; their corresponding server must be running. The simulator uses a full-screen railway view with the original A246 cab and compact driving overlays. No Mono, .NET or OpenBVE installation is needed to play.

## Drive

Enter the cab to enable audio. Keep the doors open for the initial 15-second dwell. Close them with **O**, release the brake with **C**, and increase power with **D**. **A** decreases power. **C** coasts by releasing both power and brake. **K** increases braking and **J** releases it; **E** applies emergency braking, and **Q** resets safety once stopped. **H** sounds the horn, **Space** pauses/resumes and **R** resets. All controls also have on-screen buttons.

Stop within 5 metres of Central and Admiralty, then open the doors for 20 seconds. Departure is held until dwell and the authored timetable permit it. Travel is forward-only: reset if you overshoot the stopping area. The Developer panel's **Run assisted service** issues ordinary controls through the same physics and completes the normal service in 235 simulated seconds. **Restrictive signal training** selects a separate authored scenario; it does not claim to reproduce historical Island Line signalling.

The **Comparison** panel explains deliberate differences. Imported motor tables drive train audio; rolling, doors, horn, brake/air and three route announcements use original recordings. Perceptual quality remains subject to listening review. The M2 root URL loads the selected slice together; the M3 candidate loads and unloads scenery on approach and holds the train, timetable and audio clock when required scenery is unavailable.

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

[Milestone 1 handoff and test script](docs/reports/milestone-1-handoff.md)

[Milestone 2 handoff and review script](docs/reports/milestone-2-handoff.md) · [Train/reference evidence](docs/reports/m2-train-operations.md) · [Native reference setup](docs/reports/m2-reference-execution.md)

## Plan

- [Architecture and delivery plan](docs/architecture-and-plan.md)
- [Milestone 1 — Synthetic driving prototype](docs/milestones/01-synthetic-driving.md)
- [Milestone 2 — Imported playable service](docs/milestones/02-imported-service.md)
- [Milestone 3 — Remastered route and streamed delivery](docs/milestones/03-remastering-and-delivery.md)
- [Milestone 4 — Polished short route release](docs/milestones/04-short-route-release.md)

Every milestone ends with agent verification, a progress report, and a runnable demo. Implementation pauses for Arthur to test and provide feedback before proceeding to the next milestone. Verification claims are recorded in the reports; uncompleted milestones remain plans.
