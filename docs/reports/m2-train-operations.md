# M2 A246 dynamics and operations

Work areas C/D implementation and headless verification, 24 October 2026. Executable component and eight-car dynamics comparisons pass the declared prototype tolerances below; this does not establish universal BVE compatibility or real-train fidelity. M1 APIs remain unchanged.

## Inputs and implementation

`src/import/train.ts` parses selected `BVE2060000` A246 Train.dat. `parseTrainDat(text, sourceName?)` returns version1 ImportedTrain with canonical `.definition`, SI traction curves, configured three power/three brake combined handle, delay and jerk settings, electric-command/delay-filling brake settings, car dimensions, built-in device flags, four normalized motor tables, and conventional sound basenames. `parsePanelCfg` preserves repeated 2D cab sections/properties for browser presentation. Other train.dat versions are explicitly rejected; malformed active values report source context. Five unused acceleration rows in the original are excluded from active traction curves.

Pinned reference: OpenBVE1.14.1.2, commit `7523cdecb9f7fed599d0c0949cb15f6999072dc7`. Algorithms inspected locally in `source/Plugins/Train.OpenBve/Train/BVE/TrainDatParser.cs`, `source/TrainManager/Power/BVE/BVEAccelerationCurve.cs`, `source/TrainManager/Motor/BVE4/MotorSound.cs`, `source/TrainManager/Brake/AirBrake/ElectricCommandBrake.cs`, `source/TrainManager/Brake/CarBrake.cs`, `source/TrainManager/Train/BrakeSystem.cs`, and `source/TrainManager/Car/Axle/BVEAxle.cs`. Source references and factual values are not independent whole-train telemetry.

`src/core/service.ts` exports `createService(route, train, configuration)` with copied `.state`, `.dispatch`, fixed `.step`, `.reset`, `.drainEvents`. It structurally fits M1's fixed-step runner. State extends M1 with actual handle notches, motor acceleration, BC/MR pressures, next stop, visited stops, schedule error, door side, safety state and section occupancy. Commands add horn, emergency brake, acknowledge and constant-speed toggle. Tick-addressed one-shot events have reset-epoch/sequence IDs. Reset discards pending events, clearances, announcements, pressures, delayed controls and stop progress.

## Preserved train formulas

Traction acceleration interpolates the first two acceleration values below v1, follows inverse speed between v1/v2, then the configured exponent beyond v2. Values convert km/h/s and km/h into SI. Jerk fields convert by0.01; pinned OpenBVE1.14.1.2 then clamps all effective motor jerk to at least10m/s³, which is preserved; pressure and pressure rates by1000. Source A246 has1m/s³ power jerk,3m/s³ brake jerk,0.1s power delays,0.5s brake handle application delay, and additional0.5s motor-brake application/reduction delays from legacy #DELAY rows5/6. Driver/actual handles follow the source queued-change algorithm, including the reduce-steps field. Electric motor brake maximum follows `sqrt(maximumAcceleration × serviceDeceleration)`. Motor brake cuts out below configured2km/h; cylinder pressure supplies low-speed stopping. Brake control2 sets cylinder target to only the deficit when motor deceleration is insufficient. Emergency bypasses motor braking and fills toward350kPa; service maximum320kPa. Cylinder charge/release uses the pinned nonlinear pressure-rate expression and source0.3 service-charge multiplier. Resistance uses default rolling0.0025 and aerodynamic1.1, projected gravity and source frontal areas.

Source flags enable ATS-Sn and constant-speed equipment, disable ATC/EB. The selected route has no operational safety beacons or signals. No native plugin is loaded. This baseline therefore does not fabricate an operating historical ATC system from cab artwork.

## Motor/audio contract

`selectMotorSounds(train,speedMps,motorAccelerationMps2)` returns up to two independent voices with table/sample index/pitch/gain. OpenBVE uses nearest-even `Round(abs(speed)*18)` (0.2km/h rows), endpoint clamping, `pitch=rawPitch/100`, `gain=(rawGain/128)^0.25`, and acceleration-ratio gain scaling. It does **not** linearly interpolate adjacent motor-table rows. Tests explicitly check midpoint tie cases and table boundaries; browser gain transitions may smooth playback without changing table semantics. Zero motor acceleration means no motor voices, including coast despite continued rolling sound.

The original legacy conventional map includes motor0–9, run0/4/5, air/air-zero, brake release, door open/close, three horn variants, point, equipment Loop.wav, and pilot lamp Leave.wav. No Rub.wav, compressor samples, ATS.wav or Flange.wav exist in A246. Brake.wav must not be represented as a brake-rubbing loop. Loop2.wav and Ding.wav exist but are not mapped by the pinned conventional BVE2 parser; any training-specific use is authored and must be labelled. Route announcement assets/events remain imported separately. Browser owner verifies actual decode/playback/voice cleanup and listening, which headless event tests cannot establish.

## Operations and authored scope

Stops retain source chainages445/1420/2270m and door sides. Blank source timetables are replaced explicitly with authored arrivals0/105/215s and departures15/125/235s, origin15s dwell and20s elsewhere. No historical timetable is claimed. Station arrival requires zero speed within5m. Dwell counts open-door time; premature closing is refused while the doors remain open and accumulated boarding time is preserved. Power and physical departure are held until dwell and scheduled departure, including downhill/brakes-released cases. Signed stopping error and arrival schedule error are displayed. Doors cannot open while moving or outside a valid station stop. Final stop completes only after dwell and authored completion time.

The first manual-review fix separates immediate driver brake reductions (`Brake.wav`) from pressure-exhaust events (`Air.wav` / `AirZero.wav`), following the pinned native handle and cylinder sound-watermark logic. The watermark resets on charging and steady pressure; repeated render frames do not replay an event. Native `AirHigh` event identity is retained, but A246 has no corresponding sample, so it is silent rather than substituted. Open doors hold the actual brake at maximum: moving the driver's handle still plays its sound, while pneumatic exhaust waits for actual pressure release after door closure.

Restrictive demonstration is **separate authored training**: signal1800m protects section1800–1950m, static traffic releases at185s, conservative braking-envelope supervision and optional overspeed protection are scenario-only. Base source service has no extra overspeed intervention. Occupancy includes eight18m bodies plus seven0.3m coupler gaps:146.1m physical footprint; release waits for rear clearance. Warning clears when traffic releases; acknowledged intervention requires zero speed. This is a training ATP approximation, not an ATS-Sn reproduction or a claim about historical Island Line signaling.

## Declared approximations requiring comparison/acceptance

- Source #CAR declares8motors/0trailers but front-motor flag0. The pinned parser creates7powered15t cars and an unpowered **zero-mass front car** (105t total), a contradictory source quirk. The explicit normalized fixture repairs only that flag0→1, yielding8powered cars120t/144m body length. Source/default coupler gaps add2.1m to occupancy. Raw and normalized binary measurements are both retained; no real MTR dimension claim is made.
- Aggregate rigid dynamics retain sixteen axle sample locations: each car center lies half a car behind the front, successive centers18.3m apart, front/rear axles±7.2m. Gravity is the equal-weight average of all16 projected axle slopes; all normalized cars have equal15t mass. Coupler forces/loading/readhesion and reservoir propagation remain aggregated. Inherited adhesion150% supplies a traction cap, inactive for this slice because4.413m/s² exceeds maximum powered1.333m/s².
- Air density1.225kg/m³ and gravity9.80665m/s² are fixed rather than route atmosphere calculations. The benchmark source atmosphere defaults20°C (roughly1.204kg/m³); resulting drag differences are within the measured bounds.
- MR starts at a deterministic midpoint740kPa instead of OpenBVE's per-car random reservoir pressure. A simplified aggregate compressor and fixed source transfer coefficients replace independently evolving reservoir volumes.
- Handle changes use source queued values/due times and power reduce steps. Constant-speed control remains a simple traction cut at target rather than the full source controller; it is not exercised or scored in the selected reference drive.
- Doors change logical state instantly with stationary/interlock requirements; no per-leaf physical animation/timing or native stop-adjust alarm reproduction is claimed.
- Base ATS-Sn has no source beacons to process in this slice. Training signal/speed supervision is authored separately, and must not be scored as historical safety fidelity.
- Canonical TrainDefinition carries an authored120km/h maximum for M1 compatibility; Train.dat itself has no maximum-speed parameter. The imported model's operating rules derive from route/scenario rather than asserting this as a real limit.

These are explicit limitations, not silently accepted compatibility claims. The measured reference scope below covers acceleration, coast, service/emergency braking and a steep transition; browser/audio/scene acceptance is recorded separately.

## Headless evidence

Commands: `npm test -- tests/train.test.ts tests/service.test.ts tests/serviceReplay.test.ts tests/referenceComponents.test.ts tests/referenceTrajectories.test.ts`; result **23/23 tests pass**, five files,432ms on24October2026. `npm run typecheck` also passes. Numerical analytic assertions use10–12 decimal places for isolated curves/rates. Render-schedule equivalence is required within1mm/0.001m/s; observed snapshots/events are exactly equal in this runtime.

Tests cover independent acceleration-stage values, source unit/default conversion, malformed active data, nearest-even motor boundaries/pitch/gain, panel sections, analytic coasting resistance, actual notch delays/jerk, service/emergency brakes to rest, nonlinear pressure rates, moving-door/power interlocks, downhill premature-departure hold, opt-in overspeed, high-speed multi-announcement crossing/dedup, rear clearance, warning release, emergency acknowledgement, multistop dwell/completion/reset, and moving checkpoints across30/60/144FPS. Comparisons include expected tick counts at30/100/150/220s; completion240s is also checked without masking in-motion scheduling drift.

`tests/fixtures/imported-service-definition.json` holds numeric normalized source route characteristics (22 coalesced equivalent-gradient/curvature segments), stops and announcement identities. `tests/fixtures/imported-service-replay.json` holds328 actual public control commands recorded using `serviceDrivingCommands`; playback never changes position/phase. Full imported service completes at tick14100=235s, Central arrival tick6417=106.95s/error+0.904527m, Admiralty arrival tick12570=209.5s/error+1.941941m. Three source announcements fire once each. Final doors open; completed stops are Sheung Wan/Central/Admiralty. Separate training controller stops before red, waits for release, clears the section with its rear and completes without intervention.


## Executable reference scope and results

`tools/reference/Probe.cs` invokes the official release `TrainManager.dll` acceleration and electric-command-brake methods directly. No duplicated train formula computes its expected outputs. Fifteen traction values and21 cylinder-pressure checkpoints are committed in `tests/fixtures/openbve-1.14.1.2-components.csv`; normalized TypeScript matches within predeclared1e-12m/s² and1e-6Pa respectively.

`tools/reference/TrajectoryProbe.cs` calls the official `Train.OpenBve.TrainDatParser.Parse` on the actual A246 file, followed by official delayed power/brake handles, `TrainBase.UpdateSpeeds`, per-car brake systems, `CarBase.UpdateSpeed` and couplers. The scaffold supplies track follower positions/slope vectors, a nonrendering host, and a renderer placeholder needed only by parser-side visibility setup; physics assemblies are unmodified. It does not call the complete graphical `TrainBase.Update` station/audio loop. Each run has8empty cars, initial BC0, all MR740kPa (instead of random startup pressures), source0.3m nominal coupler gaps, and front chainage0. Raw source is parsed separately from a temporary normalized file that changes only the front-motor flag. No native library becomes a game dependency.

Protocol: fixed60Hz for60s; driver power3 at0s, coast at20s, full service brake or emergency at30s. Each case records120 moving/stopped checkpoints every0.5s, so final rest cannot mask transient disagreement. Flat track and a3% uphill transition from100m to200m exercise both uniform acceleration and sixteen axles crossing short grades. Expected CSV comes from the official assemblies exclusively. Tolerances were set before evaluating the revised model: **maximum2m front-position error and0.05m/s speed error across all sample points**, plus final stopping-position error within2m. No initial-position offset correction was needed after using consistent18.3m center spacing.

| Normalized benchmark | Max position error | Max speed error | Native stopping position | TypeScript stopping position | Result |
| --- | ---: | ---: | ---: | ---: | --- |
| Flat, service brake | 0.365581m | 0.018261m/s | 679.176193m | 678.810612m | pass |
| Flat, emergency | 0.333392m | 0.017853m/s | 667.623359m | 667.289967m | pass |
| 3% transition, service | 0.276711m | 0.016346m/s | 647.892637m | 647.615926m | pass |
| 3% transition, emergency | 0.268353m | 0.015971m/s | 636.852141m | 636.583789m | pass |

The initial head-only grade model exceeded0.52m/s transient error and4.1m position error on the same transition. That model was replaced by the16axle average before acceptance scoring; its discrepancy is not waived. The current comparisons include moving acceleration/coast/braking points, not just the stationary tail.

Raw parser behavior is deliberately **not** the gameplay target: at20s flat raw reports19.712624m/s and normalized22.473494m/s, even though front positions are248.476330m and248.040095m respectively. The raw massless front car can have zero actual speed while coupler corrections move its track position, lowering OpenBVE's unweighted average speed. Raw flat stopping positions are671.229476m (service) and672.940576m (emergency), compared with normalized679.176193m and667.623359m. This surprising reversal is retained as evidence of the source inconsistency, not hidden through imposed front-car mass. The first exploratory scaffold had imposed15t and was discarded; committed raw measurements preserve the real parsed mass0.

Exact regeneration/comparison commands from repository root:

```sh
tools/reference/run-probe.sh > tests/fixtures/openbve-1.14.1.2-components.csv
tools/reference/run-trajectories.sh > tests/fixtures/openbve-1.14.1.2-trajectories.csv 2> reference-content/reference-trajectory.log
node --import tsx tools/reference/compare-trajectories.ts
npm test -- tests/train.test.ts tests/service.test.ts tests/serviceReplay.test.ts tests/referenceComponents.test.ts tests/referenceTrajectories.test.ts
npm run typecheck
```

The two native commands require the ignored official release/extracted Mono layout documented in the scripts; they do not install frameworks or require broad keyboard permissions. Ordinary committed tests require no native runtime: they consume the measured CSV fixtures. `tests/fixtures/openbve-reference-provenance.json` records release/source commit, source Train.dat SHA256, official assembly SHA256 hashes, harness hashes and exact commands. `docs/reports/m2-native-trajectory-comparison.json` records computed maxima and sampled phase checkpoints. These are source/executable comparisons for the selected normalized content, not measurements of a real railway.
