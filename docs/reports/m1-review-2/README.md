# M1 presentation revision — simulator HUD

Arthur requested a design closer to leading train simulator screenshots. This M1 revision follows the composition visible in [Train Sim World 5](https://www.pushsquare.com/reviews/ps5/train-sim-world-5) and [SimRail 34WE EMU gameplay](https://www.sector.sk/video/77892/simrail-2021-ukazuje-hratelnost-a-jazdu-vlakom-34we-emu.htm): an immersive full-viewport cab view, compact objective in the upper left, small session actions, and clear driving instruments close to the lower edge. Sources informed composition, not copied artwork. The frontend-design skill was applied with Arthur's functional game-interface preference taking priority over its editorial typography guidance.

The permanent website header/footer and large serif welcome headline are removed. The procedural world fills the viewport; restrained windshield framing and a low dashboard sill surround it. A small start/pause card gives instructions. Actual next-stop distance and progress remain upper-left. Speed, line limit, handles, doors and stop error occupy the lower-right cluster; step controls and key labels remain accessible lower-left. At smaller widths the instruments sit above a compact full-width control strip. Developer content scrolls internally. No new physics, imported content, timetable, signals or fictitious instrument readings were added.

Changed source: `src/main.ts` (HUD markup and small start/pause copy), `src/client/style.css` (full viewport responsive HUD), `tests/browser/verify.mjs` (separate evidence destination, viewport settings, layout bounds/no-scroll assertions, wait for rendered scene, close Developer for clean driving captures). The simulation, contracts and track geometry are unchanged.

Validation:

- `npm run typecheck`: passed.
- `npm test`: 28/28 passed.
- `npm run build`: passed, including after the final small-pane overlay position fix. Existing large Babylon.js chunk warning remains.
- `BASE_URL=http://127.0.0.1:4173 SMOKE_ONLY=1 EVIDENCE_DIR=docs/reports/m1-review-2/desktop node tests/browser/verify.mjs`: passed at 1920×1080 in installed Chrome156.0.8078.47, WebGL2.
- Same command with `EVIDENCE_DIR=docs/reports/m1-review-2/pane VIEWPORT_WIDTH=700 VIEWPORT_HEIGHT=656`: passed at700×656.

Both production runs verified door/traction interlock, mouse and keyboard stepping with button focus, acceleration, emergency brake, pause holding tick, blur pause and reset, plus no document scrolling and critical controls/instruments contained in the viewport. No page errors, request failures or HTTP errors occurred. Both initialized the actual-command assisted replay and reached tick31 in0.5167 simulated seconds. This focused presentation revision did not rerun the85-second full service or actual hidden-tab test; existing M1 evidence covers unchanged simulation/lifecycle code. New measurements and entry/driving screenshots are saved separately under `desktop/` and `pane/`; the original M1 evidence is preserved.

Self-inspection: opened actual desktop and pane screenshots. Track/signs render upright, dashboard values and keyboard labels remain visible, Developer is collapsed in driving captures, and the small start card clears the instrument cluster after adjustment. Final two browser runs were concurrent, so their startup numbers are contention-affected and are not a new performance baseline. Original full-drive timing remains the applicable M1 baseline.

The route scenery remains provisional M1 geometry. This revision adopts genre HUD composition while preserving original procedural assets; detailed cab modelling and imported routes remain outside this change.

Final production JS artifact: `dist/assets/index-vi1VJ2uC.js` SHA-256 `2275d248e026b7a18a5285b11351b8438aa1c0dc3ee01662488bab375427aa87`. This revision identity supplements the preserved original M1 identity; no commit was made by this agent.
