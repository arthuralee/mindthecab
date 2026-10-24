# Browser train simulator

A browser train simulation built in TypeScript, with selected BVE content converted into a modern format and remastered through a reproducible content pipeline.

Milestone 1 is implemented: a synthetic two-station railway, generic train dynamics, a browser driving console, and a recorded full-service replay. User review is the next gate; Milestone 2 has not started.

## Run the demo

Development was verified with Node 22.15.0 and npm 10.9.2. Players only need a desktop browser.

```sh
npm ci
npm run dev
```

Open [the development demo](http://127.0.0.1:5173/). For the production build:

```sh
npm run build
npm run preview -- --port 4173
```

Open [the production preview](http://127.0.0.1:4173/). These are local URLs; their corresponding server must be running. The revised simulator HUD uses a full-screen railway view with compact objective and instrument overlays. Desktop 1920×1080 and embedded 700×656 layouts were checked.

## Drive

Enter the cab, close the doors with **O**, and increase power with **D**. **A** decreases power. **C** coasts by releasing both power and brake. **K** increases braking and **J** releases it; **E** selects maximum braking and cuts power. **Space** pauses/resumes and **R** resets. All controls also have on-screen buttons.

Stop within 5 metres of Hill Gardens, then open the doors for five seconds to complete the service. Travel is forward-only: reset if you overshoot the stopping area. The line limit is advisory in this prototype. The Developer panel's **Run assisted service** plays recorded commands through the same physics, completing the drive in approximately 85 seconds without teleporting.

This milestone has procedural scenery and no audio. It does not yet import BVE content or stream route assets.

## Verification

```sh
npm run typecheck
npm test
npm run build
```

Browser checks run against a running local server and an installed Chrome executable. On macOS, the default executable is Google Chrome in Applications; other hosts can set `BROWSER_EXECUTABLE`.

```sh
BASE_URL=http://127.0.0.1:4173 node tests/browser/verify.mjs
BASE_URL=http://127.0.0.1:4173 node tests/browser/visibility.mjs
```

The first check runs a full service; `SMOKE_ONLY=1` runs only the shorter interaction checks. The visibility check opens an isolated temporary browser profile to test real foreground/background transitions. Neither test attaches to personal browser tabs.

[Milestone 1 handoff and test script](docs/reports/milestone-1-handoff.md)

## Plan

- [Architecture and delivery plan](docs/architecture-and-plan.md)
- [Milestone 1 — Synthetic driving prototype](docs/milestones/01-synthetic-driving.md)
- [Milestone 2 — Imported playable service](docs/milestones/02-imported-service.md)
- [Milestone 3 — Remastered route and streamed delivery](docs/milestones/03-remastering-and-delivery.md)
- [Milestone 4 — Polished short route release](docs/milestones/04-short-route-release.md)

Every milestone ends with agent verification, a progress report, and a runnable demo. Implementation pauses for Arthur to test and provide feedback before proceeding to the next milestone. Verification claims are recorded in the reports; uncompleted milestones remain plans.
