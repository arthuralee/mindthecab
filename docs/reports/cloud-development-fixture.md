# Compact cloud development fixture

Completed 27 October 2026. The goal is a small checkout and a fast test environment for application agents.

The checked-in fictional Harbour Test Railway and Test EMU use the normal catalog, schema-2 route/train families, loader, windowed scenery, simulation, saved dimensional cab and Web Audio. Three stops span 1,060 m of driving on a 1,200 m railway, including a curve, grades, two station-exit signals and a short tunnel. The cab has live speed/brake needles and a closed-door lamp. Four short synthesized sounds exercise motor/running loops, doors/brake effects and horn without third-party media.

The complete saved library is **100,358 bytes**, including its catalog and owner manifests; its 14 pinned files total 92,051 bytes. The test enforces a 128 KiB complete-library ceiling. Geometry buffers are 1,296 bytes per owner. Source inputs and offline authoring tool are tracked; startup serves saved assets without generation. Tool/input hashes identify each build, and a temporary rebuild must match all saved files byte-for-byte.

`npm run dev:fixture` serves a complete isolated public root. It never installs or merges the fixture into `public/content/`. Missing content returns 404 without local-library fallback. No `src/` changes, source-content imports, production catalogs, package publishers or credentials were needed. This repository-owned fixture is the explicitly requested small exception to leaving real imported/generated content uncommitted.

## Verification

- Full suite: **109 test files / 525 tests passed**; typechecking and `npm run build:hosted` passed. The existing Babylon bundle-size notice remains.
- Complete ordinary-control fixed-step drive: 8,423 ticks / 140.38 simulated seconds, all three stops served, no misses, final stop error −0.82 m. The maintained regression also enables signal enforcement and rejects intervention/missed stops.
- Fresh-checkout fixture verification: **13.30 seconds** for browser verification using Playwright's pinned Chromium 156 headless shell with software rendering. The fixture's two focused tests took 225 ms. Dependencies installed with `npm ci` in 4 seconds using the host's npm cache.
- Browser checks: normal library selection and player startup; open-door traction interlock; actual acceleration; horn playback; both cab needles changing; pause; terminal station jump and dwell; tunnel inspector rendering; old scenery placements evicted. No runtime, missing-resource, delivery, audio-decode or external-network errors.
- Screenshots were inspected. This found and corrected cab framing and missing tunnel geometry before completion. Distinct glTF mesh records preserve component transforms through existing asset-container cloning; no renderer workaround was added.

The clean export contained **533 files / 6,843,842 bytes** before dependency installation, excluding Git history. It had no `node_modules/`, `reference-content/` or `public/content/`. Applying the exact staged Git patch to a HEAD archive, then running `bash tools/cloud/setup.sh`, passed. This confirms the fixture is independent of private local content and installed dependencies. No test/preview servers were left running.

Evidence copied to ignored `test-results/cloud-clean-checkout/` includes `report.json`, library, moving-cab, terminal and tunnel screenshots. Full-service driving is checked by the simulation test; the fast browser check uses public station navigation rather than claiming a complete real-time browser drive. Audio decoding/playback counters do not establish listening quality, and screenshots do not establish user visual acceptance.

## Cloud handoff

Use `bash tools/cloud/setup.sh` as the cloud environment install script and the startup instructions in [cloud development](../cloud-development.md). It installs locked dependencies, Chromium's headless shell and Linux libraries, then runs typechecking and fixture verification. No hosting or content secrets are required. Browser downloads and system dependencies belong in the environment cache, not Git.

The clean-checkout test ran on macOS/Node 22.15.0. A Linux cloud VM was not created or tested in this local task; its environment still needs to be configured/published and its setup run there. Normal browser startup and fixture verification require only localhost access once dependencies/browser are installed.

No one-off scripts were retained. The fixture builder maintains the saved package, the shared preview gained an isolated mode, and the retained browser verifier accepts explicit saved roots and fresh evidence directories. See [tool index](../../tools/README.md) and [browser review guide](../../tests/browser/README.md).
