# M1 simulation verification

Verified 24 October 2026. Work area C is complete for the generic synthetic model; browser integration and measurements are recorded separately by their owner. This model makes no real-train or BVE compatibility claim.

## Public API

`src/core/simulation.ts` exports `createSimulation(route, train, scenario)`, `FIXED_DT_SECONDS` (1/60 second), `createFixedStepRunner(simulation, beforeStep?)`, and `applyReplayTick(simulation, commands)`. Definitions are runtime-validated at construction. The simulation exposes a copied readonly `state`, `dispatch(command)`, `step()`, and `reset()`.

Replay commands execute before the step starting at their integer tick. The browser runner uses seconds, accumulates fixed steps, and offers `interpolationAlpha` and `reset()`. Its optional callback runs immediately before each tick, allowing tick-addressed input playback independent of rendering. Paused/completed sessions discard elapsed time. A frame gap over 0.25 seconds pauses and clears the accumulator. Browser visibility handling must also explicitly pause and clear the accumulator.

## Physics and station policy

The point-mass model includes notch-scaled traction and brakes, rolling resistance, quadratic drag, and gravity projected along gradient. Braking overrides traction. Constant acceleration is integrated analytically within each tick, including the interval reaching zero or maximum speed. Gradient and drag are evaluated at the start of the tick. Travel is forward only; rest cannot drift backwards. Open doors hold position and cut power. Doors can only toggle at exactly zero speed.

The session starts boarding with doors open. First motion starts driving. A stop requires zero speed within ±5m of the destination marker. Feedback records signed actual stop error (positive means beyond the marker). Open doors must remain open for the destination dwell to complete the service; closing them resets dwell. Moving away invalidates arrival. Reset restores every initial state field, including tick, dwell, pause, doors, handles, phase, and feedback. Route speed limit is advisory in this prototype; the train maximum is enforced. Track ends are hard forward boundaries.

## Verification evidence

Exact commands:

```sh
npm test -- tests/simulation.test.ts
npm run typecheck
```

Result: Vitest 5.0.5, 1 test file passed, **11/11 tests passed**, 152ms reported duration. TypeScript completed successfully. No DOM, Babylon.js, native runtime, or network dependency is imported by the simulation.

Independent analytic checks use 1000kg mass, 1000N traction, no resistance, and 2000N brakes. Ten seconds of traction gives 10m/s and 50m travel. Ten seconds of coast adds 100m at unchanged speed. Braking from 10m/s stops in 5 seconds over 25m and stays at rest for another ten seconds. Uphill and downhill checks independently compute `1 − g·gradient/√(1+gradient²)` at one second. Additional checks cover exact speed-cap crossing, zero coast, downhill door hold, moving-door interlock, power interlock, pause/resume, reset, arrival tolerance, and consecutive dwell.

Acceptance tolerances fixed by M1 are 1mm position and 0.001m/s speed. Analytic assertions are stricter (8–12 decimal places). Moving replay snapshots at 10, 40, and 70 seconds assert the exact expected tick count and are exactly equal at simulated 30, 60, and 144 FPS; completed full-service snapshots are also exactly equal in this JavaScript runtime, exceeding those tolerances; cross-engine bitwise equality is not asserted.

## Recorded regression drive

`src/content/fullServiceReplay.ts` and `tests/fixtures/full-service.json` contain six recorded input commands. They close doors, apply notch4, coast at tick864, apply maximum brake at tick4198, and open doors at tick4791. A controller was used only to derive these recorded inputs; playback dispatches commands and advances physics without changing position or completion state.

Headless final state after tick5091 / **84.85 simulated seconds**:

| Field | Result |
| --- | --- |
| Position | 1099.3547473895185m |
| Speed | 0m/s |
| Stopping error | −0.6452526104815206m |
| Phase | completed |
| Doors | open |
| Dwell | 5 seconds (floating representation 4.999999999999988) |

For the five-to-ten-minute user review, combine the 85-second recorded demonstration with a manual departure/coast/brake attempt, a reset, and visibility/pause checks. Browser owner supplies the concrete UI script and measured frame behavior. No M2 work was started.
