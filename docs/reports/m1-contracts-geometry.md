# M1 contracts and geometry verification

24 October 2026. Work areas A/B implemented for synthetic content only. No claim of BVE compatibility. Selected BVE source route/train, plugin requirements, provenance and service extent remain unresolved and must be supplied before M2.

## Shared API and conventions

`src/core/contracts.ts` defines schema version 1 route, train and scenario definitions; station and segment definitions; track samples; driver commands; tick commands; state/snapshot and minimal event contracts. Core definitions, validation and track geometry import no Babylon, DOM or network code. `src/content/synthetic.ts` provides the hand-authored 1,200 m railway, a generic EMU and service from chainage 40 to 1,100 m.

Coordinates use +Z initial forward, +Y up and +X right. Chainage is 3D arc length. Gradient is rise per horizontal run. Curvature is heading change per horizontal meter; positive curves right. Track sampling integrates each segment analytically with a stable midpoint/sinc expression. Constant slope and curvature are the M1 supported geometry.

`sampleTrack(route, distanceMeters)` accepts the closed domain [0, routeLength(route)] and throws RangeError for nonfinite/outside distances. Internal joins select the following segment. Position and heading remain continuous; tangent remains continuous at equal-grade joins. The synthetic climb, descent and arrival grade boundaries deliberately kink pitch; vertical transition curves are deferred. Floating-point residual at the final segment does not reject a valid fractional-length endpoint.

Runtime validation accepts unknown JSON-like values and throws path-specific diagnostics for invalid schema, IDs/references, nonfinite/negative values, invalid notches, station positions, duplicate IDs and overflow of total route length. The destination must be ahead of start for this one-way scenario.

## Exact checks and results

- `npm install --cache /private/tmp/mtrsim-npm-cache --fetch-retries=0 --fetch-timeout=20000`: passed, after sandbox network escalation. Initial restricted attempt stalled and was cancelled.
- `npm install -D vitest@^5.0.5 --cache /private/tmp/mtrsim-npm-cache --fetch-retries=0 --fetch-timeout=20000`: passed; audit reported zero vulnerabilities. Replaced initial Vitest 3 selection after audit findings.
- `npm test -- tests/track.test.ts tests/validation.test.ts`: 2 files / 14 tests passed, Vitest 5.0.5, 24 October 2026 16:26 EDT.
- `npm run typecheck`: passed during contracts/geometry integration. Root owns final integrated build/typecheck and browser evidence.

Independent analytic cases cover a 75 m straight; quarter-circle R=100 m (including left curvature); 3:4:5 constant slope; combined inclined quarter-circle; position/heading continuity; equal-grade tangent continuity; explicit grade changes; domain boundaries and fractional chainage endpoint. Acceptance tolerances are 1 mm position / 0.01 degree orientation; analytic results also satisfy tighter assertions. Validation tests load valid fixtures headlessly and reject malformed JSON shapes, unsupported version, unknown references, invalid numeric values, out-of-route stations, duplicate IDs and length overflow.

## Development baseline

Node v22.15.0 and npm 10.9.2. Lockfile records dependency resolution. Project scripts: `npm ci`, `npm test`, `npm run typecheck`, `npm run build`, `npm run dev`. Reference desktop reported by coordinator: Apple M3 Pro, 12 CPU cores, 18 GB memory, macOS 26.7. Browser/backend, viewport, launch timings and frame measurements belong to the integrated browser report. Proposed later-release budgets remain unmeasured targets here.

## Independent clean-directory integration verification

24 October 2026, 16:28 EDT. Copied source, tests, docs and configuration into `/private/tmp/mtrsim-clean.1MQ6MU` using `rsync -a --exclude node_modules --exclude .git --exclude dist --exclude reference-content ./ /private/tmp/mtrsim-clean.1MQ6MU/`. This copy had no installed modules or prior build output.

From that directory with Node v22.15.0 / npm 10.9.2:

1. `npm ci --cache /private/tmp/mtrsim-npm-cache --offline`: passed in 2 seconds, 38 packages added, 39 audited, zero reported vulnerabilities. The cache contains the registry artifacts from the authorized initial installation. A machine without that cache uses plain `npm ci` and registry access.
2. `npm run typecheck`: passed.
3. `npm test`: passed, 4 test files / 27 tests, Vitest 5.0.5, 249 ms reported duration.
4. `npm run build`: passed, Vite 7.3.7, 2,180 modules transformed, 11.76 seconds. Emitted main bundle 5,991.77 kB / 1,311.08 kB gzip, CSS 5.49 kB / 1.97 kB gzip. Vite emitted its standard large-chunk advisory; build exit code 0. Babylon barrel imports account for broad module inclusion; bundle optimization is a recorded limitation for this procedural M1 demo.

A fresh development launch uses `npm ci`, `npm run dev`, then `http://127.0.0.1:5173`. Production preview uses `npm run build` then `npm run preview`. The clean-directory build validates package-lock installation and compile/build behavior; root owns the actual browser driving evidence.

Independent read-only integration review confirmed that core imports remain headless and presentation consumes simulation snapshots. Reported to coordinator for correction: README's stale planning status/absent launch instructions; the client `startupMs` initially measured only renderer initialization rather than navigation startup; reset initially retained the paused overlay paragraph. No source changes were made in this integration review.
