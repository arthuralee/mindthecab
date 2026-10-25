# F / R46 normalized package

The F route and R46 now enter the same offline content pipeline as the existing RW routes. CSV route syntax becomes the shared `NormalizedRoute` geometry/service representation; object CSV/B3D syntax becomes the same mesh representation and glTF output; source BMP/PNG becomes packaged PNG; train.dat, panel2.cfg and sound.cfg become versioned train/panel records with bound asset IDs. The browser receives the existing manifest/service/train/panel/glTF/audio formats and typed operational rules. It does not load a NYC source format or evaluate BVE expressions.

The catalog adds `nyc-f-r46`, using route `nyc-f` and train `r46`, while retaining the separate remastered default and four original choices. Playable bounds are 1145–2349 m: Stillwell Avenue–Coney Island, West 8th Street–New York Aquarium and Neptune Avenue. The F card uses orange identity; the header now says Railway Simulator. Source camera coordinates and the normalized R46 cab are selected through the same manifest presentation interface.

## Frozen package verification

| Package | Build ID | Result |
| --- | --- | --- |
| Island / A246 | `2b6ba42ef1adc6ecd9f1` | Identical to prior package |
| Island / A279 | `875a7e845953a97fbf47` | Identical to prior package |
| Tsuen Wan / A246 | `75eccf4f25e788bd62ff` | Identical to prior package |
| Tsuen Wan / A279 | `a8b458b83f1c87f78d56` | Identical to prior package |
| F / R46 | `84f392af6282b3013177` | 431 files, 377 assets, 1245 placements; all references/hashes verified |

The saved remastered package remains independently pinned and verified. The new F package is 57.44 MB (57,441,235 hashed-file bytes). Three station departure cues retain source durations of 7.40, 6.28 and 7.36 seconds. R46 sound roles and typed cab images resolve to packaged asset IDs; the FLAC music-horn sample exists and is packaged with its actual extension. The original packages retain their existing serialization and hashes, including opt-in use of the new `#CAB` alias only for R46.

The verifier now checks schema versions, local manifest files, glTF dependencies, normalized cab image/sound bindings, departure cue assets/durations, speed restrictions, and signal visual placement references. Raw source adapter operations and executable/source-format runtime files are rejected.

## Source compatibility and deliberate limits

The missing source `8thAve/Back_Mt.bmp` background is explicitly replaced with the pinned official OpenBVE Uchibo `Back_Mt.png` compatibility mountain backdrop. This is not verified-identical source artwork or a real NYC skyline. The alias is restricted to the audited F source hash and the pinned background hash; the original packages do not opt in to this background renderer.

Read [the source dependency audit](nyc-f-source-dependencies.md) for exact source hashes, missing-path compatibility substitutes, inspected geometry purposes and the twelve omitted decorative placements. Required rails, stations, operational signal heads and sounds are retained. Substitute scenery is explicitly identified as bundled compatibility content, not verified-identical original assets.

Signal animated files are compiled offline into concrete red/clear glTF states and typed bindings. The compiler accepts only audited section divisions and the exact timed expressions; altered timer coefficients/thresholds and unknown scripts fail. Native divide-by-zero returns zero, preserving the three static `DoubleR` FreeObj heads as fixed red. Those decorative FreeObj heads have no operational signal binding; the separate SigF placements remain operational. Source timers clear after 4.53 seconds under native rounding, with 55 m or 40 m approaches. No generic expression interpreter ships in the player.

Source 24-unit/984-tonne physics are retained; extensions define eight physical cars and a 178.74 m extent. This is an explicit source representation, not a real-world mass correction. Native ATS/rain/wiper features, source nighttime transitions and needle damping remain unavailable. Source additive blending is normalized as glTF material metadata and handled by the common world loader; source half-distance/exponent glow parameters are retained and the common loader applies the native distance-based opacity formula per placement. Flange/suspension/button sound roles and automatic compressor cycling are not fully implemented by the baseline audio system; packaged sounds do not imply every native trigger is implemented.

## Checks and evidence

Typecheck, 16 source mesh/PNG/animated compiler and consolidation tests, all package builds/verifiers, and the independent saved-remaster verifier passed. The CSV adapter combines static source builders before shared glTF material grouping, reducing unique glTF primitives from 2848 to 696 (75.6%) and producing 6247 placed primitives. A pre/post-export triangle comparison checks every position, normal, UV, material and face sidedness; no geometry is removed. The four original build IDs remain exact matches after this optimization. Parent-task verification passed 168 tests and all six ordinary-control service replays; the F replay completed in about 255.92 seconds. Runtime browser validation and the actual F route preview capture run serially in the coordinated GPU window. No creative assets or other-thread remaster study files are changed, and generated content remains ignored.


## Neptune scenery continuation

Scenery now imports through 2625 m, providing 276 m of source continuation beyond the unchanged 2349 m final stop. The former 2350 m boundary left the forward view empty at Neptune. Source curves at 2375/2450 m and the continued elevated track/scenery now remain available beyond the platform. All new required dependencies resolve through existing source files and the already audited compatibility mappings; no additional aliases or decorative omissions were introduced.

A pre/post package comparison retains all 1118 prior placement IDs, asset bindings and positions. All prior route segments and geometry blocks are byte-identical. In the final 2325 m construction block, six rail-9 placement pitches now use the next source rail point (+0.00950082 rad instead of the old boundary extrapolation −0.0104996 rad); seven rail-1 pitch changes are only floating-point rounding (2×10⁻¹⁸ rad). No other prior placement fields change. The three stops, scenario, adhesion, announcements, markers and speed limits are identical. Existing run-sound events remain, with two additional events beyond the playable bounds. The source 2351 m SigF31 exit head is now included and correctly holds for Neptune departure permission. The inline source `6` diagnostic remains preserved.

The continuation regression checks the unchanged stop list, prior route geometry, prior placement data apart from terminal-block pitch interpolation, final 2600 m geometry block and Neptune exit binding. All 19 targeted CSV/signal/mesh tests and TypeScript pass. Full library rebuild and all six package verifications pass; the four original identities above and saved remaster `7edda7fa65019fa63d40` are unchanged. All six service replays complete with zero interventions and zero overspeed; F remains exactly 255.91666666666666 simulated seconds with three departure cues. Terminal browser review is performed separately by the runtime work area against this package.
