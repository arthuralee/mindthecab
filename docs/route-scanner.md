# Internal route scanner

Open **Developer → Route scanner** in any prepared driving session, or add `&inspect=route` to its service URL. The scanner opens separately and pauses the original driving session. It uses the selected route, train camera and shared renderer; it does not author or publish content.

Example local link for the full Island remaster:

`http://127.0.0.1:4192/?service=island-line-full-remastered-a246-remastered&inspect=route&at=3000`

## Controls

- Scrub the timeline, enter chainage in metres, or jump using the station list/dots.
- **Scan route** sweeps continuously at 25, 100, 250 or 500 m/s. Use the direction arrow to reverse, or pause at any point. Reaching a route endpoint stops the scan; explicitly starting again from the outgoing endpoint restarts at the opposite end.
- **Space** starts/pauses; **← / →** moves 25 m; **Shift + ← / →** selects the previous/next station. Editable fields retain their native keyboard behavior.
- **Cab** and **HUD** control inspection visibility. The default clear view hides both. Platform doors stay closed, and cab instruments show the paused service state.
- **Save frame** downloads a PNG of the rendered view, including the cab when enabled, without the HTML review controls/HUD. The filename records the service and chainage. Export is disabled while a requested view is loading.
- **Copy view link** records service/train selection, chainage, scan speed/direction and cab/HUD visibility. Opening it restores a paused inspection view. If clipboard access is unavailable, a selectable link field appears.
- **Play service** leaves inspection and opens the normal service at its authored start. It does not turn the inspection camera into an operational station jump.

The `at`, `rate`, `direction`, `cab` and `hud` parameters hold the bookmark settings. Ordinary service URLs continue to use the normal driving experience. The scanner is exposed in Developer tools, not as another player appearance mode.

## Loading and scope

The camera advances only after its current requested view has rendered. When a new view requires scenery, the last complete frame remains visible until that scenery is ready. The UI distinguishes requested chainage from readiness; `mindthecabDebug.report().routeScanner.renderedMeters` records the actual last rendered position. Failed assets stop the sweep and expose **Retry scenery**. Hiding the tab pauses scanning, with no catch-up jump on return. Existing scenery-window residency and dependency validation remain in use.

The simulation stays paused, its time/position are unchanged, and no audio engine is started. Inspection therefore assesses scenery, layout, joins and visibility; it does not verify timetable operation, signals in motion, driving performance or audio. The source geometry defines the available extent. A shortened package remains shortened.

## Verification, 25 October 2026

- Five transport tests cover asynchronous loading holds, endpoint/reverse behavior, bounded steps after long frames, hidden-tab pauses, invalid/limited seeks, station navigation and service-preserving bookmarks. The transport, game-frame and runtime-performance selection passed **10 tests**; application typechecking and the production build passed.
- Chrome 156.0.8078.47 swept the complete **0–7900 m** Island remaster in **15.907 seconds** at 500 m/s on the local development preview. Peak scenery residency was **three chunks**. Service time stayed at zero and its position remained unchanged; no asset or page errors occurred. This is a camera sweep, not an end-to-end operational drive or performance certification.
- Browser checks exercised station dots/dropdown/previous-next navigation, distance stepping, reverse motion, frame export, bookmark restoration and return to a successfully started normal service. A deliberately delayed asset held the last frame and disabled capture. A separate simulated asset failure/retry, hidden-tab pause, original Island view and portrait layout check verified recovery and generic use.
- Re-run `BASE_URL=<local-url> node tests/browser/route-scanner.mjs` and `BASE_URL=<local-url> node tests/browser/route-scanner-recovery.mjs`. Ignored screenshots, clean PNG and JSON reports live under `reference-content/evidence/route-scanner/`.

The user's request for an internal scanning tool explicitly scopes this runtime/UI work separately from the preceding content-only remaster. No content assets, catalog entries, route/train packages or operational algorithms are changed.
