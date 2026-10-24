# Milestone 1 Synthetic driving prototype

Build a small railway that Arthur can drive immediately in a desktop browser. Prove the simulation and presentation boundaries using controlled fixtures before introducing legacy content.

Status: implemented and ready for user review, 24 October 2026. Arthur authorized implementation and delegation to Sol subagents. Required checks passed; see [handoff and verification evidence](../reports/milestone-1-handoff.md). User acceptance remains pending. Governing plan: [architecture and delivery](../architecture-and-plan.md).

## Demo outcome

A two-station synthetic route with a straight, curve, gradient, simple station geometry, and a basic cab or driving display. Arthur can depart, change power and brake notches, coast, stop at a marker, operate doors, arrive, and reset. Show speed, controls, next-stop distance, door state, and stopping error. The visual finish is intentionally provisional, but the driving loop must be understandable and functional.

## Work areas and independently verified outcomes

### A Contracts and reference scope

Create the TypeScript project, runtime schemas, explicit SI-unit conventions, and tiny hand-authored route/train/scenario fixtures. Define only the contracts needed for this demo. Record the reference device, browser/backend, viewport, launch procedure, and preliminary performance budgets.

Audit candidate BVE content if available: format generation, file dependencies, required train plugins, service extent, and asset provenance. Ask Arthur for candidate route/train names or files if they remain unknown; continue synthetic work while waiting. Selection is required before M2 starts, not for this synthetic demo.

Agent verification: typecheck and production build pass; invalid references and nonfinite values fail schema validation with actionable errors; the headless simulation can load fixtures without importing browser or rendering modules. Save the candidate audit or a clearly unresolved selection entry.

### B Track geometry

Implement distance-based sampling of position, tangent, orientation, and gradient along connected track segments. Implement the selected path and boundary handling without exposing Babylon.js vector types in the core API.

Agent verification: fixtures for a straight, constant-radius arc, and constant slope match independent analytic expectations within 1 mm position error and 0.01 degree orientation error. Adjacent fixture segments are continuous at their joins. Out-of-range positions are handled explicitly. Tests evaluate expected geometry, not merely round-trip the same implementation.

### C Train dynamics and station loop

Implement fixed-step motion, power/brake notches, resistance, gravity along track, pause/reset, doors, and a minimal departure/arrival state machine. Prevent power application with doors open. Keep this train model explicitly generic; selected real-train fidelity belongs to M2.

Agent verification: constant-force and coasting fixtures satisfy their independent expected trajectories; braking reaches rest without unintended reverse drift; uphill/downhill cases differ in the correct direction. The same tick-addressed input replay gives equivalent final position and speed within 1 mm and 0.001 m/s under simulated 30, 60, and 144 FPS render schedules. Door interlocks, station completion, and complete reset pass state-transition checks. Record numerical tolerances with fixtures before evaluating results.

### D Browser presentation and controls

Integrate Babylon.js, track/scenery rendering, the cab camera, input bindings, and driving displays. Use recorded snapshots to develop the display before the live simulation is ready. Initialize audio through an explicit user start action if sound is included. Support the chosen primary backend and exercise a WebGL fallback path if WebGPU is primary.

Agent verification: recorded states display the correct speed, handles, doors, and position; keyboard focus does not leave controls stuck; reset returns the view and instruments to the initial state. Losing tab visibility pauses the session and resuming does not advance through elapsed wall time. Inspect the actual browser at the target viewport for clipping, readable controls, and obvious rendering errors.

### E Integration and baseline evidence

Connect live simulation snapshots to presentation and provide a repeatable five-to-ten-minute drive. Add a lightweight development view for tick rate and frame timing. Save a repeatable input replay as a future regression fixture.

Agent verification: complete the full drive in a real browser; record browser console errors, frame-time distribution, startup time, and available memory observations. No uncaught exceptions, missed inputs, invalid simulation state, or failed required asset requests. Record measured performance separately from proposed M4 targets. Verify a clean checkout can follow the launch instructions.

## Interdependencies and sequence

| Area | Requires | Can proceed independently of |
| --- | --- | --- |
| A Contracts and scope | Nothing | All implementation |
| B Geometry | A route contract | C dynamics implementation, D presentation |
| C Dynamics and station loop | A contracts; simple gradient fixtures | B full geometry implementation, D presentation |
| D Browser presentation | A snapshot contract and fixtures | B and C live implementation |
| E Integration | B, C and D independently verified | Reference route selection |

Sequence: A first; then B, C, and D against shared fixtures; then E. If integration exposes a contract defect, update the fixture and affected component checks before repeating the demo. The reference-content audit can run alongside this sequence.

## Completion and demo script

- [x] All five areas have passing evidence or an explicitly optional unresolved route-selection item.
- [x] Launch the browser demo, close doors, apply power, and depart.
- [x] Coast on the gradient and observe its effect on speed.
- [x] Brake for the second station and receive stopping feedback.
- [x] Open doors, complete the service, and reset successfully.
- [x] Change tab and return; confirm a deliberate paused session.
- [x] Supply build ID, launch link/instructions, measured baseline, controls, limitations, and verification report.

No claim of BVE compatibility or finished visual quality is made at this gate.

## User review and continuation

Ask Arthur to assess control clarity, camera comfort, the usefulness of stopping feedback, and whether the basic driving interaction feels promising. Confirm the reference route/train and proposed device/performance scope before M2.

Pause here. Address feedback and reverify affected areas. Begin [Milestone 2](02-imported-service.md) only after explicit acceptance or instruction to continue; record remaining decisions in the handoff.
