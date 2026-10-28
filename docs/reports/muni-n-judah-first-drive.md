# Original N Judah / Siemens first drive

27 October 2026. Early drivable milestone; user visual, handling and sound acceptance remains pending.

Arthur selected the N Judah around Sunset Tunnel with a modern Siemens train, prioritizing recognizable scenery and authentic sound. Static traffic and an early driving review were accepted; audio may be deferred. During review he explicitly requested the in-app browser and photographic-style cab/building textures, pointing to the other routes' photo-based presentation. He subsequently asked to keep the local preview running for his review.

## Saved playable result

- Saved complete isolated public root: `reference-content/muni-n-judah/early-photo-v3/`.
- Build: `authored-167cd72714aeec25cbf2`.
- Route/launch: `sf-n-judah-sunset` / `sf-n-judah-sunset-sf-siemens-lrv4`.
- Train: `sf-siemens-lrv4`, two 22.86 m / 34,473 kg empty units, 45.72 m total formation.
- Four westbound stops: Duboce & Church (55 m), Duboce Park/East Portal (425 m), Carl & Cole (1915 m), Carl & Stanyan (2170 m). Playable stop-to-stop extent 2115 m; saved track/scenery extent 2290 m.
- Inferred tunnel boundaries 515–1795 m, approximately 3% westbound climb. These boundaries and rounded map alignment are not a survey.
- 152 pinned files, 37,344,973 bytes across one route and one train owner. Normal catalog, loader, shared physics and renderer; no application/schema changes or production publication.

Start or restart the saved review:

```sh
node --import tsx tools/content/preview.ts reference-content/muni-n-judah/early-photo-v3 4196 --isolated
```

Open `http://127.0.0.1:4196/` in the in-app browser. The user authorized leaving this preview running at milestone handoff. Do not stop unrelated servers on other ports.

## References and presentation

[SFMTA's N Judah page](https://www.sfmta.com/routes/n-judah), its linked map API route shape and four stop coordinates anchor the geography. [Siemens' vehicle page](https://www.mobility.siemens.com/us/en/portfolio/rolling-stock/light-rail-vehicles.html) and its 2017 S200 SF sheet guide dimensions and vehicle identity. SFCTA's February 2020 packet, PDF page 97 / Exhibits 19–20, supplies actual LRV4 console/controller reference photos. Portal photographs inform the park and hillside approaches. Exact source links and uses are versioned in `content/authored/muni-n-judah/references.json` and copied into each owner.

The first dimensional blockout was too schematic for Arthur's preference. After inspecting the existing R46, 1973 Stock and C341 photo-cab workflows, the review candidate uses the same existing normalized panel technique: saved RGBA photographic-style console, genuinely transparent windshield, exact authored live MPH digits and door-status overlays. The photographic T controller, switches and wiper are static; the simulator's ordinary keyboard/on-screen controls operate the train. The main display is a readable simulation overlay rather than a recreation of Siemens' display software.

Five saved built-in ImageGen assets are under `reference-content/muni-n-judah/materials-v2/`: `cab.png`, `facades.png`, `asphalt.png`, `siding.png`, `concrete.png`. The first three surface materials originated in `materials-v1/`; the cab and three-house facade sheet were added following feedback. Complete prompts, tool, reference role and exact SHA-256 pins are in `content/authored/muni-n-judah/materials.json`. Cab/facade images are 1536×1024; surface maps are actually 1254×1254 despite the requested 1024 size. Assembly records actual dimensions, validates hashes and refuses missing or changed art; it never reruns generation.

The facade sheet supplies three Victorian/Edwardian house fronts, selected by offline UV mapping and fitted across shallow bay facets on dimensional building shells. Close-spaced houses, projecting cornices, twin street tracks, overhead wire, park trees, retaining structures, portal hillsides and stop furniture establish the initial streetscape. The art is a photographic interpretation, not actual photography of the particular blocks. Building addresses, intersections, stop furniture and landscape remain approximate. Traffic and foliage are still basic; this is a first-drive milestone, not final environmental polish. No exterior/player train or passenger interior model is claimed by this cab-focused milestone.

## Audio and operational limits

No audio assets or sound bindings are supplied. Audio was researched, but no clean verified Siemens excerpt was extracted/bound; research leads and the next clip-selection work are saved in `references.json`. This milestone is intentionally silent under Arthur's explicit permission to proceed with other aspects. Do not describe synthetic test tones or another vehicle's recordings as authentic Muni sound.

Acceleration, braking, approach grades, timetable and speed restrictions are authored preview approximations. The shared brake-pressure state is a simulation abstraction, not an LRV4 subsystem reproduction. This single westbound service has no road conflicts, ATC, deadman, switching or active opposing trains. Static traffic is the agreed starting scope. Accurate additional systems require the usual shared-capability assessment and user decision.

## Verification and review evidence

- `npx vitest run tests/authored-muni.test.ts tests/track.test.ts tests/content-packages.test.ts tests/cab-layout.test.ts`: **20 tests passed**. Includes original package determinism, owner closure, geographic extent, climbing full-service drive, photograph-owned assets, live display bindings, changed material rejection and opaque-windshield rejection.
- `npm run typecheck`: passed.
- `npm run test:fixture`: fixture integrity/driving tests passed; initial browser attempt found the bundled headless shell absent. Rerun with the documented installed Chrome `BROWSER_EXECUTABLE` override passed the normal fixture browser check in 21.45 seconds. Evidence: `test-results/content-service-TPYsqK/`. This is application regression evidence, not Muni art acceptance.
- Exact saved photographic candidate: dependency verification and fixed-step full driving passed. All four stops served, none missed, 420.63 simulated seconds / 25,238 ticks, final alignment error 0.155 m, no emergency brake. Maximum replay speed 10.40 m/s. Evidence: `reference-content/muni-n-judah/review-photo-v3/verification.json`.
- In-app browser: normal catalog/launch, photographic panel/window transparency, facade rendering and ordinary departure observed. The saved driving screenshot shows 37.8 km/h in the HUD and 23 MPH in the live cab display, with the closed-door indicator. Evidence: `reference-content/muni-n-judah/review-photo-v3/in-app-driving.png`. The user had begun driving by handoff; his active session was left in place.
- Earlier dimensional blockout views at eight distances, including tunnel and both approaches, remain under `reference-content/muni-n-judah/review-v2-captures/`. They are **not** screenshots of the final photographic candidate. Final full-route visual/tunnel-transition review is still for the user; fixed-step completion does not establish visual acceptance.

Authoring commands and source-only fallback are documented in `tools/muni-n-judah/README.md`. Saved assets, research downloads and package/capture outputs remain private and ignored. No temporary authoring, capture or activation scripts were retained. The main installed library, unrelated content and production hosting were not changed.
