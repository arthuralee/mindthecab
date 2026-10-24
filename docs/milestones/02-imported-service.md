# Milestone 2 Imported playable service

Replace the synthetic world with a selected BVE route section and the behavior needed to drive its selected train. Establish a faithful baseline before remastering.

Status: review candidate, 24 October 2026. Automated implementation/reference/browser verification passes; human listening and Arthur's acceptance remain pending. Implementation was delegated to Sol agents, with independent integration review and work-area commits by the coordinating agent. [Handoff, demo instructions and evidence](../reports/milestone-2-handoff.md). Governing plan: [architecture and delivery](../architecture-and-plan.md).

Content preparation, 24 October 2026: Arthur authorized extraction/organization of his downloads and delegated selection. [The completed audit](../reports/bve-content-audit/README.md) selects Island Line Sheung Wan → Central → Admiralty with A246 as an explicit replacement for the absent default train. Extracted sources are available directly in `~/Downloads/bve/Routes` and `~/Downloads/bve/Trains`; original archives are preserved in the sibling backup. [Executed reference comparisons](../reports/m2-reference-execution.md) document the raw source quirks, explicit normalizations and measured fidelity scope. The reference is pinned to OpenBVE 1.14.1.2, commit `7523cdecb9f7fed599d0c0949cb15f6999072dc7`.

## Demo outcome

Arthur can drive a recognizable imported station-to-station service, with original or minimally adapted visual assets, appropriate controls and train response, functional doors, timetable feedback, and the signals/safety behavior required by that service. A visible comparison report explains preserved behavior and deliberate differences.

## Work areas and independently verified outcomes

### A Importer and compatibility inventory

Inventory the selected source command set and dependencies. Implement only the required format subset, with small fixtures for encoding, units, paths, defaults, placement, and relevant preprocessing. Produce normalized route data and an ImportReport with source locations and stable logical IDs.

Classify features as preserved, explicitly approximated, or unsupported. Missing visual assets must be visible in diagnostics. Required operational features must block a runnable release instead of being dropped. Pin any random preprocessing choices for comparisons.

Agent verification: fixture conversions produce independently specified positions, values, and diagnostics; source errors include useful file/context information. Two builds from identical inputs produce equivalent semantic output. The selected segment has no unresolved required dependency or hidden operational omission.

### B Original asset conversion and packaging

Convert required scenery, cab/exterior assets, textures, and sounds into browser-compatible forms. Preserve placement, UVs, transparency, scale, and relevant animation semantics. Build a manifest with asset identities, hashes, dependencies, and source provenance. Establish an override mechanism but avoid broad visual upgrades yet.

Agent verification: every manifest reference resolves; conversion fixtures preserve known transforms, transparency and texture orientation; repeated source objects share intended asset resources. Compare actual browser views at predetermined track positions with OpenBVE captures using documented camera settings. Separate placement differences from expected rendering differences.

### C Selected train behavior

Map the selected train's characteristics into explicit parameters and implement the necessary traction, braking delays, handle behavior, cab indications, and sound responses. Inspect custom plugin requirements. Port or rebuild the required behavior in TypeScript; do not add a .NET runtime or native helper.

Agent verification: headless acceleration, coast, service-brake, and emergency-brake scenarios produce documented trajectories. Compare against OpenBVE telemetry where available, otherwise measured reference runs with stated resolution. Declare comparison tolerances based on the evidence before scoring results. Every discrepancy outside tolerance is fixed or explicitly proposed for user acceptance; precise fidelity is not claimed from screenshots alone.

Audio is a required part of this area. Import the selected train's motor sample/pitch/gain tables and conventional sound mappings; drive powered, coasting and braking sound from actual simulation state. Include available rolling, brake/air, door, horn and required safety sounds, plus in-scope route announcements. Document missing recordings and intended approximations. A single generic engine loop does not meet this criterion.

Audio verification: independently specified fixtures check motor-table interpolation/sample selection and one-shot event timing/deduplication across frame schedules. Exercise explicit audio start, pause/background/resume, reset and repeated service without duplicate loops or stale announcements. Capture and listen to the browser's acceleration→coast→brake→door cycle and a route announcement, compare with available reference audio, and record audible gaps, clipping or loop discontinuities. Include audio dependencies and decoded sizes in the asset report. Playback quality requires listening evidence as well as automated checks.

### D Railway operations and service rules

Implement the selected service's occupancy sections, signal transitions, speed limits, stop positions, dwell rules, and onboard safety behavior. Use scripted traffic or occupied sections if needed to exercise restrictive signals, without building a general traffic platform. Clearly label any demo-only scenario fixture.

Agent verification: scripted train positions drive expected signal transitions; the rear of the train must clear a section before release. Crossing an event between ticks triggers it exactly as specified, including high-speed cases. Door interlocks, early departure, overspeed/signal intervention where supported, and service completion pass transition scenarios. Compare selected reference transitions against OpenBVE, separately from graphics.

### E Integrated service and compatibility evidence

Connect A through D to the M1 client, complete the selected service, and expose useful feedback without developer-only clutter in normal play. Capture reference viewpoints and replay controls using fixed content versions.

Agent verification: complete one normal service and the relevant adverse operating cases. Required events occur in order and reset clears all session state. No uncaught exceptions or unresolved required resources. Record startup, p95 frame time, estimated asset residency, and download size on the M1 reference environment. Set concrete content/memory budgets for M3 from these measurements and the agreed M4 performance targets.

## Interdependencies and sequence

| Area | Requires | Can proceed independently of |
| --- | --- | --- |
| A Importer | Selected source, M1 schemas and geometry | C dynamics, D operations |
| B Asset conversion | A dependency inventory and stable IDs | C and D, using isolated asset fixtures |
| C Train behavior | Selected train audit and M1 simulation | Route scenery and full import |
| D Operations | Infrastructure/scenario contracts and service audit | B visual conversion, using scripted positions |
| E Integrated service | A, B, C and D independently verified | Remastering work |

Sequence: audit and contracts first; implement A/C/D against fixtures; begin B once source identity is stable; integrate in E. Do not expand the importer to unrelated BVE formats as a prerequisite for this demo.

## Completion and demo script

- [ ] All five areas pass completely: automated checks pass; perceptual listening and user acceptance remain pending.
- [x] Load the imported service and recognize the station and route layout.
- [x] Drive the selected train using documented controls.
- [ ] Hear state-driven motor, running, braking and door sounds, exercise the horn and an in-scope announcement, and review reference differences.
- [x] Encounter a demonstrated signal restriction and observe the appropriate response.
- [x] Stop, open doors, satisfy dwell rules, and complete the service.
- [x] Inspect a concise comparison of original placement and operating behavior.
- [x] Supply compatibility matrix, reference captures/measurements, replay results, measured budgets, build ID, and launch instructions.

If reference execution is unavailable, report the blocked compatibility criteria explicitly; an imported scene alone does not complete this milestone. A hand-authored replacement route may aid debugging but cannot stand in for successful import.

## User review and continuation

Ask Arthur whether the route feels recognizable, train handling and audio are credible, and the operational scope matches expectations. Present approximations individually and identify their effect. Agree which station, cab features, and nearby scenery deserve remastering first.

Pause here. Incorporate feedback and reverify affected areas. Begin [Milestone 3](03-remastering-and-delivery.md) only after explicit acceptance or instruction to continue.
