# Piccadilly full-route fidelity extension — 24 November 2026

Arthur accepted the Knightsbridge lighting and wayfinding checkpoint, then requested: “ok this looks great. apply this to the whole route”. The local **Piccadilly Line · Lighting showcase** extends that saved treatment through the full retained family: the peak and normal Baron's Court–Arnos Grove services, and the Wood Green Siding service. The original/main Piccadilly family is retained. This is content-only work, with no production publication or runtime changes.

## Saved result

Selected candidate: `reference-content/remaster/candidates/piccadilly-full-family-v1`, manifest SHA `ab432168060c248bc566171d7a252c798619ccd6eabe50e91f3e3993333dd7ac`. Target family remains `piccadilly-line-fidelity-pilot`; existing links are stable. Each source variant and launch ID gains the existing `-fidelity-pilot` suffix. The shared 1973 Stock train remains unchanged.

Source family `piccadilly-line-remastered` is pinned at `a0673657b441851b4dc0a8274159fbdfe972f2fe533604adec061cad2e42d326`. Publication replaces only the accepted experimental checkpoint `piccadilly-fidelity-wayfinding-v3`, SHA `ba4d4f34f9db73a967a8cb2c087ad5128b4d143412602fb098ea022c65c1724f`. That parent contains current PCC announcements; historical visual snapshots must not replace it or reset its audio.

All **20 underground stations** now have source-fitted dimensional fluorescent fittings, baked wall/platform/vault illumination, reviewed surface normals and a local saved reflection section. Accepted Knightsbridge assets and its cube are exact. Nineteen additional stations use 24 new module bakes, including five special end-module layouts. Russell Square's mirrored platform is explicitly authored on the correct side. Baron's Court and Arnos Grove retain their daylight/source station geometry, with the shared track, crowd and wayfinding improvements; they do not receive underground ceiling bakes.

Seven further sign mesh types and six end-wall types receive 19 saved images. Exact interchange text, platform messages, arrows and mirrored UV handling are plan data. Ivory ceramic ends replace the strong yellow treatment while preserving source alpha apertures, red fire doors, name panels and masked hardware. The previously accepted three assets/five images are retained. Earlier TfL Signs manual research guides the hierarchy; Gill Sans remains a local approximation of New Johnston. Some legacy interchange boards, props and advertisements remain visibly coarse.

Five further passenger mesh types use the existing eight saved poses/four MIT-licensed Microsoft Rocketbox adults and shared 2048² atlas. One source composite sheet requires three reviewed upright anchors; an inverted below-floor duplicate is retained as source storage, rather than turned into extra people. All figures remain static. The accepted tunnel lining, conduits, 40 rail meshes, front spotlight and cab response remain; three siding-specific rail assets additionally use the same append-only rail recipe.

## Authoring and preservation

[The workflow](../../tools/piccadilly-remaster/README.md#full-route-extension) separates preparation, resumable bakes, saved assembly, wayfinding, figures and sibling extension. Source-bound plans are `full-route-plan.json`, `full-route-wayfinding.json`, `full-route-figures.json` and `full-route-variants.json` under `tools/piccadilly-remaster/`.

Private study: `reference-content/remaster/studies/piccadilly-full-route-2026-11-24/`. Selected bake workspace: `lighting-v3/`, Blender 4.5.10 LTS/Cycles Metal, 64 samples, 3072² maps, 100% reported coverage for all 24 jobs. Raw scene/radiance inputs, probes, source inventory, source/output hashes, executed tool snapshots and rejected preparations are retained. Publication only consumes saved files. Each runtime map is nominally 36 MiB RGBA before mipmaps; route streaming limits visible sections, but this is not a measured GPU residency budget. Twenty saved 256px reflection sections use one active cube, with no live station lights or reflection capture.

Saved layers are `piccadilly-full-lighting-v1` (`8f0ad8c0…`), `piccadilly-full-wayfinding-v3` (`0c23dedb…`) and `piccadilly-full-figures-v1` (`7e18845f…`), followed by the selected three-variant family. Wayfinding v3 reuses verified saved raster outputs from v2; source/vector/output pins must agree. New sibling appearance is shared only when original source ID, kind, native identity **and actual saved file bytes** match. Each service retains its own stops, timetable, scenario, recordings and import evidence.

`preservation-v1.json` records all 49 accepted pilot/sign assets exact, 42 newly selected source meshes retaining original geometry buffers/accessors/views and node poses, all earlier assets/evidence exact, the accepted cube exact and all three services' nonvisual bytes exact (76/72/70 assets). Original placements remain 14,815/14,788/14,582. Dependency preflights find no recoverable missing asset; Wood Green's inherited `Object/lusigs/tb/shunt_tun.csv` remains genuinely absent without a package-scoped candidate. No new omission or signal substitution was introduced.

## Verification and measured cost

Canonical staging passes with 238 launches, 40 owners, 124 variants and 40,071 pins. Staged catalog SHA: `f681146b0c130fc64183ea43f3e0855fa37715c27096b3db9989f4d9577cdd48`. Application and explicit offline-tool typechecking pass. Thirty-two focused tests pass across nine files, including mirrored tube preparation, source-byte-compatible variant extension, saved lighting, source normals, static figures, rail recovery and guarded publication.

The broader suite has 689 passes and two failures. Both failures reproduce against clean HEAD with the same pre-existing local library: `lt1973-remaster.test.ts` expects three pairings despite the already-installed remastered/pilot services, and `train-compatibility.test.ts` expects a retired Island pilot launch rather than its accepted main replacement. These local-catalog assertions were not changed as part of this remaster. Logs retain the clean-baseline comparison.

Fixed-step ordinary-control replay completes all three services: 22, 22 and 21 stops, including Wood Green Siding. This verifies operational completion separately from browser imagery and listening acceptance. The source recording bytes remain exact; no new audio processing or listening-quality claim is made.

Matched foreground in-app browser samples at Green Park, chainage approximately 74,235.4 m, cab/HUD off, one 3D scene, **1310×983 canvas**, same desktop:

| Metric | Accepted pilot at Green Park | Full-route candidate |
| --- | ---: | ---: |
| FPS | 60.00 | 60.02 |
| p95 frame interval | 19.4 ms | 18.4 ms |
| Maximum frame interval | 32.8 ms | 18.8 ms |
| Mean synchronous render work | 6.34 ms | 6.89 ms |
| Draw calls | 334 | 338 |
| Active indices | 1,457,025 | 1,559,652 |

The 60 Hz presentation cap hides headroom; added render work is approximately 0.55 ms in this sample. This does not establish mobile suitability, GPU time, total memory residency or cold-network startup. Browser evidence under `test-results/piccadilly-full-route-2026-11-24/` includes matched before/after views, mirrored Russell Square, Hyde Park Corner's special end, King's Cross and Finsbury Park signs, Finsbury Park's portal and the daylight terminus.

## Local installation and review

Guarded stage `stage-v1/` under the study root is now activated. Source, installed experimental checkpoint and live catalog guards passed before replacing the experimental owner and adding two service choices. Installed catalog SHA is `f681146b0c130fc64183ea43f3e0855fa37715c27096b3db9989f4d9577cdd48`. Recovery is scoped to that stage's `original-public/content/`, rather than a complete library. The stage is now partial because its owner moved into `public/`; do not serve it afterwards or overwrite live content with it.

A 250 m/s scanner traversal from 68,294 m passes all 22 stops and reaches 91,362.7 m with scenery ready and no captured warning/error logs. Its final ten-second daylight/continuation sample is 59.50 FPS, p95 20.1 ms and maximum 41.8 ms; it includes placement/removal work but no new imports during that sample. It is not a full-route frame-time distribution. The ordinary local library shows three showcase variants after activation. The private 4197 preview is stopped; the user's normal 5173 server is retained.

The accepted pilot approval is retained separately. New route-wide artwork remains pending the user's visual review, with explicit packaged approval/evidence. The full showcase is local only; production/main-family promotion is a separate operation.

Normal installed library → Play → Start works. An initial Play → pause → Green Park jump remained on “Loading…” without console errors; the captured view is retained as `iab-jump-held.png`. Newly saved glTF HTTP responses were valid JSON. A fresh session's Start → Stations → Green Park then completed with ready scenery, advancing simulation, running audio, current PCC arrival/departure calls and empty runtime/audio/delivery errors. A subsequent pause-menu → Russell Square jump also completed. The first hold remains an intermittent, unisolated player/browser observation; it is not established as a content defect or a resolved runtime bug. No core change was made to mask it.

Ordinary doors/coast/P2 controls depart Russell Square, reaching 77,244.39 m at 9.19 m/s with audio running. Emergency braking then stops at 77,303.44 m with 414.8 kPa brake cylinder pressure and advancing ticks. Both reports have ready scenery and empty runtime/audio errors. The installed review tab is restored at Green Park, 74,235.4 m.
