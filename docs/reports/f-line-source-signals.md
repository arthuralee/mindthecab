# Full-route source signal verification

Verified 25 October 2026 against saved conversion outputs after the day/night texture repair. This is an operational/state integrity check, not a visual approval or a full service traversal.

## Source coverage and native reference

The canonical F local/express source declares 68 animated signal models. All 68 compile through the finite typed expression vocabulary; all 53 unique referenced state mesh files parse without failures or malformed-face recovery. Model selection uses source expressions, never a filename whitelist.

| Source expression | Normalized behavior |
| --- | --- |
| `section / 0` | Fixed state zero; native division by zero returns zero. |
| `section / 2`, `section / 4` | Native section aspect selects the declared head state. |
| `if[trackDistance>D \| section==0,0,min[value+0.5*delta/T,2]]` | Independent head timer; source approach distance and `T=1.49` or `1.51` preserved, including intermediate state. |
| `floor[mod[TIME*0.95,2]]` | Repeating two-state visual driven by simulation time. |

Reference source: `reference-content/OpenBVE/source/OpenBVE/Game/ObjectManager/AnimatedObjects/FunctionScripts.cs` supplies `LastResult`, simulation delta, zero-divisor, track-distance and section-index semantics. `OpenBveApi/Objects/ObjectTypes/AnimatedObject/AnimatedObject.cs:254` uses `System.Math.Round`, including ties to even. `Plugins/Route.CsvRw/Namespaces/Track/Track.cs:590` binds `CurrentSection + offset` in expression order. The implicit section zero has aspects zero/four; an invalid referenced section evaluates to zero.

All heads bound to a station's first section after its stop share its departure hold. Upcoming station exits remain restrictive until the stop is served, dwell and departure time are satisfied, and doors close. Completed stops release their holds. Regression tests cover a skipped stop triggering intervention and completed origin release without releasing the next station exit.

## Saved-output state audit

A read-only audit evaluated every saved definition at far approach, close approach, intermediate timer state, cleared timer state, paused time, passed position, reverse approach, and an explicit held section. It checked state bounds and required saved visual bindings.

| Saved scope | Routes | Signal definitions | Signal conversion errors | State or binding failures |
| --- | ---: | ---: | ---: | ---: |
| Primary route sources, excluding embedded object-directory backups and add-ons | 45 | 11,944 | 0 | 0 |
| All converted source records, including embedded legacy routes and add-ons | 64 | 15,160 | 0 | 0 |

Native built-in signals lacking packaged meshes use an explicitly disclosed generic red/yellow/green head. The fallback follows normalized stop/intermediate/clear state at a default right-side offset. It does not infer extra timer behavior. A Babylon NullEngine test verifies position, aspect switching and visibility.

## Presentation and operating scope

Distinct daytime/nighttime texture identities are retained. Current source rendering selects the authored daytime texture and records `NIGHT_TEXTURE_DAYTIME_FALLBACK`; native brightness blending remains a disclosed visual approximation. Identical day/night pairs need no approximation warning.

Existing single-player clear-ahead-section scope remains in force. AI occupancy and native plugin execution are not added. Timers, departure holds and stop-signal intervention continue to operate in the shared service core.

Full source data remains intact while scenery assets and nodes load within a moving chainage window. Tests cover nonzero startup, four concurrent loads, shared signal variants, eviction, stale completion, and per-asset retry. The simulation and timetable wait for required scenery; browser presentation and full assisted traversal are separate verification.
