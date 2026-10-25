# NYC F source route adapter and dependency review

Selected source: `Routes/NYC Subway F Line - v5.0 RC/Route/NYCT-F [v5.0]/SMEE/F [CI To 179 - Culver LCL - 6 Av LCL - Queens EXP].csv`, SHA256 `fd4c76b49dde06c079c646c4a5b79d5a213d7fc4e695ed8941c2f7e6313cc3a2`. Sources remain untouched. The bounded service starts at Stillwell Av–Coney Island 1145m, calls West 8th Street–New York Aquarium 1723m, and ends at Neptune Avenue 2349m. Geometry is imported through2625m, including approach context from900m and276m of scenery beyond the final stop. Later source sections and commands are outside this service.

`src/import/csvRoute.ts` is an offline syntax adapter. CSV comma expressions, semicolon arguments, With namespaces, structure declarations, source chainage, stations and operational events normalize into the same command IR and `NormalizedRoute` consumed by RW imports. Shared `importRouteCommands` handles curves, grades, 25m construction blocks, rail transitions, free objects, walls and newly supported dikes. Runtime consumes normalized JSON; it never parses CSV/RW or evaluates source expressions. Existing RW output still builds baseline `2b6ba42ef1adc6ecd9f1`.

The real source normalizes three source stops, 1313 placements after explicit decorative omissions, twelve operational source signal placements, four speed-limit events, three timed signal heads, source run-sound mappings, two arrival announcements and station departure sound references. Source time11.0430/11.0500 becomes relative0/30s with30s first dwell; later blank times retain explicitly authored105/215s targets and source11s dwells. Doors are left/right/left. Default CSV speed unit is km/h converted to m/s; explicit `Options.UnitOfSpeed` is honored. Source unlimited `.Limit0` uses an explicit finite120km/h simulation boundary rather than JSON Infinity. Nonzero source cant is retained as signed metre metadata; cant forces and suspension remain an explicit approximation.

## Explicit source-bound compatibility choices

These mappings apply only to the exact source hash above. Substitutes preserve inspected intended geometry type, but are **not asserted byte-identical to the missing originals**. Each applied mapping records its source line and placement count in the generated import report.

| Missing source path | Bundled substitute | Purpose |
| --- | --- | --- |
| `6thAve/nothing.b3d` | `LefShut1/Nothing.b3d` | Source comment says No track; substitute verified four coincident vertices, zero faces |
| `lefshut1/null.b3d` | `LefShut1/Nothing.b3d` | Empty ground geometry |
| `LisaRaye2/trescrgr2.b3d` | `IND Valley Stream1/TresCrGr2.b3d` | Elevated transverse structural beams |
| `LisaRaye2/Elevated curves/El705L3L.csv` | `IND Valley Stream1/EL705L3L.csv` | Curved elevated rail/catwalk, left third rail; texture references rail.bmp/Catwlk2.bmp |
| `LisaRaye2/Elevated curves/El705L3R.csv` | `IND Valley Stream1/El705L3R.csv` | Matching right-third-rail curved track |
| `LisaRaye2/ElTieGre4.b3d` | `Octavia1/ElTieGre4.b3d` | Elevated ties/track bed |
| `nyctcommon/dne.b3d` | `LefShut1/DNE.b3d` | DNE sign face; inspected DNE.bmp reference |
| `nyctcommon/dnebk.b3d` | `LefShut1/DNEBK.b3d` | DNE sign back |
| `LisaRaye2/Sea Beach/conductorsboard.b3d` | `LefShut1/conductorsboard.b3d` | Conductor stopping board; inspected Conductorsboard.bmp reference |
| `CulverS/F6/CI_dep.wav` | `CulverS/F6/Coney Island_dep.wav` | Same-station departure cue compatibility substitute |

Absent decorative `8thave/elsignpole3.b3d` (5 placements), `6thave/garbage can/garbage_can.csv` (5) and `8thave/railing03s.b3d` (2) are explicitly omitted with path/count warnings. This removes decorative poles, garbage cans and railings; it does not remove operational signal heads, track or station platforms. Missing required resources outside these exact reviewed choices still fail packaging. Referenced substitute textures and transitive assets are checked by the common content packager.

Source line2490 includes a valid numeric CSV expression `6` after the2349m stop, resetting subsequent expressions to6m. The adapter preserves native expression positioning and records `SOURCE_INLINE_CHAINAGE_RESET`; it does not invent a repaired source position. This source error affects origin context, outside the driven1145–2349m bounds.

## Signal semantics and evidence

The pinned local OpenBVE reference is `reference-content/OpenBVE` at commit `7523cdecb9f7fed599d0c0949cb15f6999072dc7`. `Plugins/Route.CsvRw/Namespaces/Track/Track.cs` parses `.SigF` section offsets at lines550–594, station door sides and ForcedRedSignal at1175–1190, and station times/dwells/departure recordings in the same station parser. `.Section0;2;4` and `.SigF` are retained as normalized source operations. The compatibility scope is one player train with empty sections ahead; preceding AI traffic and native train plugins are excluded explicitly.

At1297m, source signal models57/58 are station timers with55m approach thresholds. Model59 at1872m is a grade timer with40m threshold. Their known source expression is `if[trackDistance>55 | section==0, 0, min[value + 0.5*delta/1.51, 2]]`, with40 for model59. The packager validates the actual canonical expression before assigning these semantics; filename alone is insufficient. `OpenBVE/Game/ObjectManager/AnimatedObjects/FunctionScripts.cs` lines499–506 defines trackDistance relative to train front/rear, with zero alongside the train, and lines38–39 reads prior LastResult for value. `OpenBveApi/Objects/ObjectTypes/AnimatedObject/AnimatedObject.cs` lines254–255 rounds the script result to a state index. Because states0 and1 are red and state2 is clear, visible clear occurs at accumulated value1.5 after4.53s, not merely at the6.04s cap. `src/core/routeSignals.ts` implements this normalized fixed-step timer without source evaluation.

Source `.Sta` ForcedRedSignal holds the first exit signal after the origin and West 8th Street until departure permission; `departureStopId` records those bindings for the service core. Native departure cues play before departure, starting at departureTime minus sound duration (`TrainManager/Train/Station.cs`387–399). Normalized stop fields carry bound asset IDs and durations for that trigger. W8 departure source PCM duration is6.28s; Neptune7.36s.

Verification: eight targeted CSV/signal tests pass, including actual source stops/timer bounds, source timetables/door sides, dikes, cant metadata, speed/run events, malformed/unsupported commands, preserved inline source positioning, exact timer clearing, pause/reset semantics and invalid timer rejection. TypeScript passes. Packaging and actual browser journey checks are reported by the common packaging/runtime work areas; source-adapter tests alone do not establish visual/audio compatibility.
