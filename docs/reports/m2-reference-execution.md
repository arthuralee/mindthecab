# M2 native reference execution

OpenBVE 1.14.1.2 runs locally on this Mac using a privately extracted Mono 6.12.0.206 runtime. The game and its TypeScript content builder do not depend on either native program. These development tools and all downloaded content remain under ignored `reference-content/`.

## Reproducible inputs

- Source tag `1.14.1.2`, commit `7523cdecb9f7fed599d0c0949cb15f6999072dc7`, cloned from the official OpenBVE repository.
- [Official macOS release](https://github.com/leezer3/OpenBVE/releases/download/1.14.1.2/OpenBVE-1.14.1.2.dmg), SHA256 `823d0d75f9cefdbd0362a49a851e3c3015600704827c48e2960dc2262370eeb3`.
- [Official Mono package](https://download.mono-project.com/archive/6.12.0/macos-10-universal/MonoFramework-MDK-6.12.0.206.macos10.xamarin.universal.pkg), SHA256 `80b0dbfa59ba9ed76dbf1393998e6a2ed2d1ccc8f5850c7a46fbe31a2aea88d8`.
- Host macOS 26.7, ARM64; the extracted Mono runtime executes as AMD64. No system-wide Mono installation.

The disk image was mounted read-only and its app copied locally; the image was ejected after reference verification. The Mono installer was extracted with `pkgutil --expand-full`; its installer scripts were not run. The local runtime configuration maps `gdiplus` to the extracted library by basename, and the launcher supplies local library and font-configuration paths. The original vendor launcher is preserved beside the local launcher. No operating-system security protections were disabled. A macOS Input Monitoring prompt appeared; the agent did not grant permission, and Arthur was advised to deny it. It is not a requirement of the browser game.

## Raw versus normalized route

The unmodified downloaded route loads, but OpenBVE's RW parser rejects nested parentheses in paths such as `isl(shw-tak)`. This drops object declarations, markers and announcements. Raw output also confirms malformed Central station fields and an undeclared FreeObj151. Logs are retained at `reference-content/raw-native-route.log` and `raw-native-launch.log`.

`node --import tsx tools/prepare-reference.ts` generates a separate private comparison fixture. It aliases the original Object/Sound directories with parentheses-free names, normalizes Central's missing forced-red field, and explicitly selects A246 in place of the missing default train. Symlink targets retain their original bytes; source downloads are untouched. The generated `reference-content/reference-fixture/provenance.json` records input/output hashes and every override. The tool refuses to overwrite existing evidence; supply a different output directory to repeat preparation.

The normalized route loads and reaches simulation. Remaining reference warnings include the source's unused zero-valued acceleration rows, undeclared FreeObj151, and missing sounds outside the selected service. The entire source route is loaded by OpenBVE, so its error count is not a count of required failures in our selected section. See `reference-content/normalized-native-route.log` for exact diagnostics.

## Visual observations

Native captures are saved privately in `reference-content/reference-evidence/`:

- `sheung-wan-cab.png`: startup at Sheung Wan, nominal stop445m.
- `central-cab.png`: startup at Central, nominal stop1420m.
- `admiralty-cab.png`: startup at Admiralty, nominal stop2270m.

These use the original A246 2D panel and default camera, window1280×720 logical pixels (screenshots2560×1496 include the56px title bar). The driver source position is x0.73m/y2.5m/z−0.7m relative to the train front, subject to OpenBVE's axle interpolation and panel camera conventions. No free-camera motion was used. Station selection uses the executable's `/station=` argument. Native keyboard camera controls did not respond under this automation session; no broader input permission was granted to make them work.

The three captures establish recognizable placement and native cab projection references. They do not by themselves establish numerical position or train-dynamics tolerances. Browser comparison findings are recorded separately as integration verification completes.

## Executable component checks

The coordinating agent independently ran `sh tools/reference/run-probe.sh` and compared its output byte-for-byte with `tests/fixtures/openbve-1.14.1.2-components.csv`; they match. The harness invokes the official release's traction-curve and electric-command-brake methods rather than a reimplementation. It covers15 traction values and21 brake-pressure checkpoints. Component tolerances are documented with the tests and train report.

## Whole-train reference measurements

The coordinating agent independently ran `sh tools/reference/run-trajectories.sh`, compared its CSV byte-for-byte with `tests/fixtures/openbve-1.14.1.2-trajectories.csv`, and ran all four trajectory comparison tests. Both checks passed. The harness invokes the official parser, delayed handles and `TrainBase.UpdateSpeeds`, including the official per-car brake, traction and coupler methods. It supplies controlled axle gradients, empty-car loading and initial reservoir pressures; it does not execute the complete native route/game loop.

The downloaded A246 configuration contains eight motor cars, zero trailers and a front-motor flag of zero. This release's parser produces a massless unpowered front car and seven powered cars, totaling105t. Raw measurements are retained. The comparison configuration explicitly repairs the front-motor flag to one, giving eight powered cars totaling120t. The source download remains unchanged. This is a deliberate normalization, not a claim that the browser reproduces the malformed train's raw behavior. Car bodies total144m; seven nominal0.3m coupler gaps give146.1m occupancy. Native screenshot captures used the original train configuration while stationary.

Four normalized60second runs cover flat track and a100m-long3% grade transition, each with full power through20s, coast through30s, then full service or emergency braking. All120 samples per run, spaced0.5s apart, are scored. Tolerances of2m position and0.05m/s speed were declared before scoring the revised model. Maximum errors were0.366m and0.01827m/s; all four runs stop within0.366m of the reference. There is no fitted offset subtraction in the final comparison. Full values are in [the numerical comparison](m2-native-trajectory-comparison.json).

These measurements exposed and corrected the release's minimum10m/s³ jerk clamp, separate motor-brake delays, queued notch changes, and the need to average gravity across16axles. The model still uses rigid aggregate train dynamics with simplified reservoirs and constant-speed control; it does not model individual coupler motion or all slip/readhesion conditions. Passing these controlled cases supports the selected prototype's handling baseline, not universal BVE compatibility.

Audible comparison remains an acceptance requirement. Browser capture and objective event/signal checks cannot establish perceptual audio quality; this session cannot listen to the recording. Arthur's listening review remains explicitly pending.
