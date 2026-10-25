# Browser train simulator architecture and delivery plan

Build a high-quality train driving game that runs entirely in the browser. Use selected BVE routes and trains as source material, convert supported features into an explicit internal format, and modernize their presentation. Use OpenBVE as a reference for compatibility while keeping the new runtime independent.

Status: 25 October 2026. M1 and M2 established the playable/imported baseline. [M3](reports/milestone-3-handoff.md) is technically verified with streamed saved assets and revised audio; Arthur’s listening/gameplay review remains pending. Arthur authorized M4 areas A/B, prioritizing loading other routes and trains, before that review. Implementation remains delegated to Sol agents with independent integration review. The curated catalog checkpoint includes the selected three-stop [F/R46 service](reports/nyc-f-handoff.md) alongside the HK services. These increments do not authorize public release or claim complete remaster coverage.

The maintained [content workflow contract](content-workflow.md) governs import → playable original → library and original → agentic remaster → separate package in the same library. Historical checkpoint reports retain their dated scope.

## Product boundaries

The current [Island Line remaster candidate](reports/island-complete-remaster.md) completes scenery for the existing three-stop service, preserving source station layouts and identity artwork. Its full production drive and recorded streaming budgets pass; user visual/gameplay acceptance remains pending. The older right-hand-platform concept remains a historical study and is not the authority for station layout.

The original first-release baseline covers one selected train and short service. The authorized M4 A/B increment expands this to a curated set of verified local route/train combinations, each with an explicit bounded service and compatibility status. One time/weather setting per service and desktop browsers on a recorded reference machine remain the target. The core experience includes power and brake controls, convincing handling and audio, doors, station stops, timetable feedback, and the signaling and safety behavior required by that service.

The game runs in JavaScript with optional browser-compatible WebAssembly. Players never install .NET, native helpers, or a desktop launcher. The importer also defaults to TypeScript; useful OpenBVE C# algorithms can be ported without retaining a required C# executable. Node.js is development and build tooling, not a player prerequisite.

Hosted, incremental asset delivery is part of the technical foundation. Accounts, subscriptions, purchases, entitlements, cloud saves, multiplayer, a public editor, mobile optimization, and universal BVE compatibility are later work. No production commerce or public publishing is required by these milestones.

The delivery goal is to avoid shipping a complete, ready-to-run route bundle at startup. Browser-delivered code and content remain extractable. Strong extraction prevention, server-side train physics, and video streaming are outside the design.

## How BVE informs this design

Classic BVE CSV routes describe construction along a distance axis: curves, gradients, scenery placement, stations, and operating events. The classic format has an implicit player rail, decorative additional rails, and construction blocks that default to 25 meters. These are import semantics, not requirements for our runtime. Other BVE generations have different formats; support is chosen from the actual reference content rather than promised globally.

Train packages separately describe driving characteristics, cab graphics, sounds, and sometimes custom plugins. Existing plugin behavior cannot be recovered merely by converting visual assets. Any required plugin-dependent behavior must be understood and explicitly ported or rebuilt.

OpenBVE provides a comparison implementation. Matching it establishes compatibility, not necessarily physical accuracy. Differences supported by better evidence can be intentional, but must be documented with their effect on the experience.

References: [CSV route format](https://openbve-project.net/documentation/HTML/route_csv.html), [train overview](https://openbve-project.net/documentation/HTML/train_overview.html), [train characteristics](https://openbve-project.net/documentation/HTML/train_train_dat.html), [train plugins](https://openbve-project.net/documentation/HTML/train_plugin.html), and [OpenBVE source and licensing](https://github.com/leezer3/OpenBVE).

## Architecture

```mermaid
flowchart TD
    A[Selected BVE content] --> B[Importer]
    B --> C[Normalized source data]
    C --> D[Content builder and validator]
    E[Remastering overrides and assets] --> D
    D --> F[Versioned manifest and runtime assets]
    F --> G[Hosted storage and CDN]
    G --> H[Browser content loader]
    H --> I[Railway simulation]
    H --> J[Presentation and audio]
    K[Player commands] --> I
    I --> L[Snapshots and events]
    L --> J
    I --> M[Journey loading requirements]
    M --> H
    N[OpenBVE comparison evidence] -.-> B
    N -.-> I
```

The importer and builder run before play. The browser runs the simulation and presentation. Hosting supplies content; it does not participate in each simulation tick.

The saved modern content package is the source of truth for play and remaster integration. Multiple source formats enter through offline adapters; they do not require parallel format-specific runtimes. See [canonical railway content](content-format.md) for current versioned contracts, format coverage and the boundary between reimporting and saved creative work.

### Content importer and builder

Treat the importer as a compiler frontend. Resolve source dependencies, encodings, units, implicit defaults, supported commands, and legacy placement conventions into normalized data. Preserve source provenance for diagnostics and comparisons. Unsupported features must produce explicit reports; required operating behavior cannot silently disappear. Apply the authorized mechanical recovery categories in [the content workflow](content-workflow.md#authorized-mechanical-recovery-25-october-2026) and save each variant’s `IMPORT-REPORT.md`/`IMPORT-REPORT.json` plus a family summary: optional resource fallback, valid cab bindings or generic cab, disclosed native ATS limitations and reported schedule estimates. These reuse the user’s scoped authorization without per-file approval; normal packaging never generates creative replacements. Outside that scope, for newly unsupported behavior, report impact, whether meaningful play remains possible and the estimated shared-core implementation scope/cost. The user chooses support, an explicit acceptable limitation/substitution, or deferral; preserve that decision in package compatibility evidence.

Keep the normalized source representation separate from remastering overrides. Assign stable logical IDs so reimporting can preserve replacements. Missing or ambiguous override targets must fail validation rather than attach to another object.

Remastering is an agent-assisted creative authoring workflow, guided by a repository-owned skill. Agents inspect source assets and supplied references, generate or edit candidates, review them in the running game and iterate. Approved asset files are authoritative; provenance and generation settings explain their origin without promising identical regeneration. The skill and supporting tools share the game repository, while large original and generated assets remain separate.

The builder consumes saved approved replacements, applies overrides, validates references, converts visual assets to standard browser formats, and produces versioned runtime content. It does not invoke generative tools during normal builds or play. Use glTF/GLB for models and appropriate compressed texture formats. The custom format carries railway semantics, scenario data, asset references, live presentation bindings, and delivery metadata rather than inventing a new mesh format.

For playable library content, schema-2 route and train families own shared assets plus a map of service/configuration variants. The schema-1 catalog retains stable variant and launch identities, with family metadata for route group → route variant (original and `[Remastered]` together) → train/configuration selection. Publish each remastered route family and any changed train/cab family as a self-contained sibling with its own manifest and asset namespace, sharing the original base family identity. Shared asset edits affect every referencing variant; variant-specific edits copy the asset and retarget only that variant. A remaster can include copied original assets wherever work remains incomplete; report that coverage explicitly. Retain the playable original family and variants in the same library and reuse an unchanged train family/configuration. The selected package declares its optional delivery manifest and cab, so ordinary service selection needs no appearance flag or runtime inheritance from the original package. Authoring may still use source mappings and legacy matching-state comparison tools. Keep source provenance and operating data intact while assigning the new published identities.

Given identical source hashes, approved replacement files, tool versions and build options, packaging must produce equivalent semantic output and stable asset hashes where the asset toolchain supports reproducibility. This requirement applies to building accepted inputs, not creative generation. Record any nondeterministic export tools instead of claiming byte-for-byte reproducibility universally.

### Railway model and simulation

Represent track as connected segments with geometry and explicit units. Initially implement one prescribed path. Decorative rails in imported content do not become operational switches or drivable sidings without additional authoring.

Separate immutable definitions from mutable session state:

| Definition | Responsibility |
| --- | --- |
| Route | Track geometry and infrastructure |
| Train | Cars, traction, brakes, handles, onboard systems |
| Scenario | Service, schedule, start conditions, required traffic |
| Visual world | Models, materials, lighting and placements |
| Content manifest | Versions, assets, dependencies and scenery chunks |

The headless simulation owns position, speed, effective controls, brake state, doors, occupancy, signals, station progress, and simulation time. It must import no Babylon.js, DOM, or network code. Start with longitudinal forces along a prescribed track, not general rigid-body wheel-on-rail physics. Add per-car detail where the selected train requires it.

Advance using a fixed timestep, initially 1/60 second, with stable event ordering. Commands are tick-addressed. Crossed events are evaluated over the traveled interval so a beacon cannot be skipped between samples. Occupancy uses the whole train. Reversal behavior must be explicitly supported or prevented by the selected scenario.

The browser controls pause and time accumulation. A hidden tab or long suspension pauses the session rather than fast-forwarding through missed seconds. Rendering interpolates snapshots; frame rate never becomes the simulation timestep. Repeatability requires fixed content versions and seeds as well as fixed steps; cross-engine bitwise identity is not assumed.

### Presentation

Design direction, per Arthur's M1 feedback: use leading train simulators as visual references. Follow the immersive cab composition and compact functional HUD seen in [Train Sim World screenshots](https://www.pushsquare.com/reviews/ps5/train-sim-world-5) and [SimRail's EMU driving view](https://www.sector.sk/video/77892/simrail-2021-ukazuje-hratelnost-a-jazdu-vlakom-34we-emu.htm): a full-screen railway view, small objective overlays, clear speed/limit and handle information, and restrained sans-serif typography. Keep branding and menu presentation subordinate during driving. As real content arrives, invest in cab geometry, materials, lighting and scenery depth. M1 adapts the composition with procedural scenery; its HUD revision does not establish finished visual fidelity. Use original assets and only show instruments backed by simulated state.

Use TypeScript and Babylon.js for the 3D scene, cameras, animation, materials, and spatial audio. Use ordinary web UI where appropriate for menus and settings. Babylon.js supports WebGPU and WebGL; select a supported backend at startup and test the actual fallback rather than assuming equivalent behavior. See [engine capabilities](https://www.babylonjs.com/specifications/) and [WebGPU support](https://doc.babylonjs.com/setup/support/webGPU).

Presentation consumes simulation snapshots and events. It cannot own signal rules, stopping positions, braking calculations, or door interlocks. A culled mesh must have no effect on railway logic. Track sampling places bogies, cars, and the cab; camera motion and cosmetic effects remain separate from operational state.

### Audio simulation and presentation

Audio is a core acceptance criterion, per Arthur's feedback. M1 is deliberately silent; M2 must establish a credible audible driving loop before visual remastering. Treat audio as a separately verifiable presentation component consuming simulation snapshots, tick-addressed events and imported sound definitions. Keep railway rules independent of playback and keep sound assets independent of visible meshes.

For the selected train, preserve BVE motor sound table semantics: sample selection, pitch and gain vary with speed and powered/braking state. Map rolling/run and point sounds, brake/air sounds, doors, horns, available equipment loops and relevant safety indications to their actual inputs. Route announcements and track events trigger at the correct position/state. Inventory missing recordings explicitly; do not substitute a generic speed loop and call it faithful. A246 already supplies 26 PCM WAV files and four motor tables to audit against reference behavior.

Use the browser audio clock for playback scheduling, with event deduplication and smooth gain/pitch transitions. Continuous sounds follow current state; one-shot events must not replay on every render frame. Start audio through the player's explicit start interaction. Pause/background suspension, resume, reset and replay must manage voices consistently without stale announcements, duplicate loops or audible catch-up. Expose master, train, environment and announcement levels without breaking simulation. Inspect actual output for clipping, loop clicks and inappropriate silence.

M3 improves the approved baseline with cab/exterior perspective where supported, tunnel/station acoustic transitions, environmental layers and a balanced mix. Any replacement recordings retain provenance. Train loops stay resident during the service; prefetch upcoming route audio and account for decoded buffers/active voices separately from texture memory. Scenery culling or chunk disposal must not abruptly cut an audible source. M4 verifies the entire audible journey and repeated-session cleanup on the agreed browsers.

Verification combines deterministic sound-event/table fixtures, representative rendered audio captures, and listening in the actual browser. Correct event counts do not establish convincing sound. Each M2–M4 demo must include an audible acceleration, coast, brake, arrival and departure sequence, with reference differences recorded and Arthur's listening feedback included in the review gate.

### Content delivery

The content loader owns fetching, cancellation, decoding, cache accounting, GPU upload scheduling, and asset disposal. Simulation ticks never await HTTP or asset decoding.

Operating data is loaded in full where practical or ahead of every dependency needed for correct simulation. Scenery is spatially chunked and prefetched based on speed, visibility, path, and supported travel direction. Track segments, signal sections, and scenery chunks are distinct boundaries. Shared assets are referenced by identity and fetched once per required version.

Pin each session to one manifest version. Start with HTTP-hosted files, then add delivery scheduling and bounded caches. If required content cannot arrive, pause before the unavailable area with a retry path; never continue with missing operating restrictions. Cache eviction controls resources and is not an extraction-prevention mechanism.

V2 may add entitlement checks and expiring asset access. That must not alter the simulation contract. Authentication, payments, and anti-cheat guarantees are not part of v1.

## Module boundaries and contracts

Use one repository with these conceptual modules; create packages only when useful for enforcing boundaries.

| Module | Contract | Independent verification |
| --- | --- | --- |
| Content schemas | Versioned definitions, explicit units, reference validation | Valid and invalid fixtures |
| Track geometry | Sample pose and gradient by segment and distance | Analytic straights, arcs, slopes and boundary cases |
| Simulation | Step commands and state at a fixed tick; publish snapshots and events | Headless trajectories and state transitions |
| Importer | Source content to normalized data plus diagnostics | Small command fixtures and selected route comparisons |
| Builder | Normalized data plus overrides to runtime manifest | Reference integrity, stable identity, repeat builds |
| Browser client | Commands in; snapshots and asset references out to presentation | Recorded snapshots and scripted UI exercises |
| Delivery | Resolve assets and journey loading requirements | Fake journeys, fault injection and resource accounting |

The minimum shared contracts are TrackPosition, TrackSample, RouteDefinition, TrainDefinition, ScenarioDefinition, DriverCommand, SimulationSnapshot, SimulationEvent, ContentManifest, and ImportReport. Use SI units internally, explicit schema versions, and runtime validation at file and network boundaries. Freeze only the subset exercised by the first fixtures; avoid designing a universal railway API upfront.

## Milestones and dependencies

| Milestone | Demonstration | Depends on |
| --- | --- | --- |
| [1 Synthetic driving prototype](milestones/01-synthetic-driving.md) | Drive a simple two-station railway in the browser | No implementation prerequisite |
| [2 Imported playable service](milestones/02-imported-service.md) | Complete a short service in a recognizable imported route | Accepted M1; selected source route and train |
| [3 Remastered route and streamed delivery](milestones/03-remastering-and-delivery.md) | Compare original and improved presentation while driving streamed content | Accepted M2 and stable asset identities |
| [4 Polished short route release](milestones/04-short-route-release.md) | Open a link and complete the finished short service | Accepted M3 and resolved presentation feedback |

Within a milestone, independent work areas may progress once their prerequisite contracts exist. Their dependency graphs describe scheduling freedom, not an instruction to spawn agents. Integration follows component verification; it does not replace it.

## Review and continuation protocol

For every milestone, the agent completes its work areas, runs their checks, exercises the integrated browser demo, and fixes failures before presenting it. Arthur's testing focuses on driving feel, visual quality, usability, and scope decisions. User testing is not a substitute for basic functional verification.

At each handoff, provide:

1. A runnable demo URL or exact local launch instructions, build identifier, and a stable checkpoint that can be reopened during review. If public hosting is unavailable, a working local browser demo is sufficient and must be labeled local.
2. A short progress report mapping each work area to completed, incomplete, or intentionally deferred status.
3. Verification evidence: exact commands, results, browser and hardware configuration, relevant screenshots or recordings, and measured performance where required.
4. A five-to-ten-minute test script with expected behavior, plus focused feedback prompts.
5. Known limitations, reference discrepancies, and proposed changes to the next milestone.

The milestone enters Ready for user review only after its required acceptance criteria pass. If a criterion is blocked, present the demo as partial and name the blocker; do not silently redefine completion. Optional scope may be deferred only with an explicit record, and removing a required criterion needs user agreement.

Then pause milestone progression. Arthur tests and provides feedback. Address requested corrections within the current milestone, repeat affected checks, and provide an updated demo. Start the next milestone only after Arthur explicitly accepts the current result or directs continuation. Silence is not acceptance. This gate comes from the user's requested workflow.

Store each handoff in a milestone report with the build identifier, test evidence, feedback, resolutions, and continuation decision. Preserve the accepted build while later work proceeds. Completed verification records live in the linked dated reports; this plan does not itself establish acceptance.

## Performance and uncertainty

M1 records the actual reference desktop, viewport, browser versions, renderer backend, and baseline timing. Initial release targets are 1080p, steady-state p95 frame time at or below 20 ms on that machine, and no streaming-attributable frame above 100 ms in a scripted traversal. Startup target is at most 10 seconds to driving under a recorded 25 Mbps, 50 ms RTT cold-cache network profile. These are proposed budgets to calibrate at M1 review, not measured capabilities or promises for all devices. Later changes must be visible at a review gate.

Choose CPU/GPU memory and content-size budgets after inspecting representative imported assets in M2, before M3 implementation. Cross-browser GPU memory figures are not uniformly observable, so report estimated residency, tracked live resources, and available process measurements distinctly.

Open decisions: reference route and train; required plugin behavior; exact short-service extent; reference hardware; target browser matrix; content permissions; and preview hosting destination. M1 can proceed with synthetic fixtures while route selection remains open. M2 cannot claim compatibility without the selected source content and comparison evidence. If OpenBVE cannot run in the available development environment, document the comparison gap and obtain reference captures or another authorized reference environment before claiming that gate passes.

Timeline estimates should be revised after the content audit and first imported drive. Compatibility surprises and manual art production are the largest uncertainties; acceptance gates take priority over an optimistic calendar.
