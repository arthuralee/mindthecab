# Milestone 3 Remastered route and streamed delivery

Prove that the imported service can look and sound substantially better while loading incrementally in the browser. Establish a repeatable workflow for upgrades and bounded resource use.

Status: technically verified candidate, awaiting Arthur’s review. Authorized on 2026-10-24 after accepting the pre-M3 art direction study. Results and limitations are in [the M3 handoff](../reports/milestone-3-handoff.md). The accepted study is a reference and checkpoint, not completed M3 delivery. Governing plan: [architecture and delivery](../architecture-and-plan.md). Preserve the original M2 and art-study entry points while implementing the new packaged version.

The initial content target remains the approved Sheung Wan platform, connecting tunnel sample and dimensional A246-inspired cab. Full station-to-station visual completion is optional expansion, not a substitute for the original audio and streaming requirements. Use the reference-machine budgets recorded in the M2 handoff: p95 frame interval ≤20 ms at 1080p; no streaming-attributable frame >100 ms; initial application/content transfer ≤20 MiB and driving ready ≤10 s under 25 Mbps/50 ms RTT; used JS heap ≤192 MiB; decoded texture base levels ≤128 MiB; decoded audio ≤64 MiB. Report limitations separately from passes.

## Current workflow contract

The [content workflow contract](../content-workflow.md) supersedes the older in-session comparison wording below. Start from a playable original and publish a separate remastered route and any changed train/cab into the same library and standard format, retaining the original. Matching-view and replay comparisons select the two packages; legacy appearance toggles remain checkpoint evidence. The original M3 measurements and pending user/listening review remain dated evidence, not approval of later candidates.

## Demo outcome

Arthur drives the same service with a visibly improved station and connecting environment, upgraded cab presentation and representative audio. Original and remastered library packages can be compared at matching viewpoints. A development delivery overlay shows actual chunks loading and unloading as the train moves. The demo also demonstrates a graceful loading interruption and recovery.

## Work areas and independently verified outcomes

### A Agentic remastering skill and approved asset overlays

Create a repository-owned remastering skill that guides an agent through inspecting original assets and reference images, proposing changes, creating candidates with appropriate tools, reviewing them in the running game, and iterating with visual/audio evidence and user feedback. The workflow is creative and judgment-driven: different assets may require different tools and iteration. Do not promise deterministic generation or turn the skill into a fixed image transformation recipe.

Approved asset files are authoritative. Preserve references, prompts/settings when applicable, source hashes, tool versions, review evidence and provenance; those records explain how the asset was produced rather than guarantee it can be regenerated identically. Never regenerate accepted assets as a side effect of a normal game/content build.

Implement supporting overlays that map logical source IDs or explicit source-bound scenery groups to approved replacement textures, materials, geometry, and audio. Preserve the original sources. Move the art study's procedural construction to an offline authoring/export step; the packaged runtime loads saved standard model/material assets and drives live instrument bindings. Skill, tools, shared schemas, game code and tests share this repository; original/converted/generated content remains outside Git.

Agent verification: exercise the skill against a real supplied-reference task and inspect its artifact/evidence decisions; validate the skill's metadata and referenced resources. Reimport unchanged source and package saved approved outputs without losing upgrades or invoking generation; deliberately remove/rename/change a source target and verify an actionable override conflict. Original and remastered builds share the same operational data unless an explicitly documented correction is selected. Asset hashes invalidate changed resources without changing unrelated asset identities.

### B Representative visual and audio upgrade

Upgrade one station, a connecting tunnel or track section, and the most visible cab elements. Improve materials, lighting, selected geometry, and sound behavior together. Preserve accurate sign text and instrument readings; do not accept invented AI lettering as restored detail. Tune representative quality presets within the agreed budgets.

Agent verification: inspect fixed before/after viewpoints, texture seams, transparency, material scale, cab readability, signage, and animated doors. Listen to acceleration, coasting, braking, and station sounds in an actual browser. Compare runtime operation before/after using the same replay. Verify resource sizes and frame time meet the recorded sample-area budgets. Automated checks establish integrity; visual and listening review establish presentation quality.

Audio quality is a separate acceptance item within this area: refine motor/rolling balance, equipment and announcement levels, loop joins, and representative tunnel/station acoustic transitions. Add cab/exterior perspective only for supported camera modes. Preserve distinctive source train character; replacement recordings need provenance and matching operating conditions. Supply matched original/remastered audio captures using the same replay for Arthur's listening review.

### C Chunk builder and versioned hosting

Partition visual content into at least three loadable chunks along the demo journey, with a deliberately later chunk that is unnecessary at startup. Separate shared assets and operating data. Publish a coherent manifest and content to an HTTP-accessible preview location; a local HTTP server is acceptable if remote preview hosting is not configured.

Agent verification: every chunk dependency resolves; shared resources are deduplicated; the session stays pinned to its manifest version during a simulated content update. A cold-cache startup request log proves the unnecessary later chunk is not fetched before driving starts. Operating data required for safe simulation is available independently of scenery visibility. No single startup bundle contains all route-specific scenery and textures.

### D Loader scheduling and resource lifecycle

Implement prefetching, bounded download/decode work, scene attachment, cache accounting, and disposal. Use time-to-entry and visibility needs, not only a fixed distance. Cover the permitted travel directions and camera views. Pause before unavailable required content with understandable retry feedback; never use missing scenery to excuse missing railway logic.

Keep core train loops resident and prefetch route announcements/environment sounds before they are needed. Track decoded audio buffers and active voices in the resource budget. Verify that crossing or unloading a scenery chunk causes no abrupt sound cutoff, missing announcement, duplicated loop or unbounded audio-resource growth; explicitly exercise the audio behavior during delivery interruption and recovery.

Agent verification: scripted journeys test prefetch order, cancellation, shared-resource reference counts, and unloading. Inject latency, failed requests, and a disconnected network; confirm controlled pause, recovery, and no simulation-state loss. Return to a previously unloaded section using an allowed traversal or reset and verify correct reload. Repeated traversals reach a bounded resource plateau within the agreed budget, with measurement limitations stated.

### E Integrated remastered delivery demo

Run the service through real asset decoding and GPU uploads under the agreed network profile. Add a developer-only overlay for requested/resident chunks, estimated memory, frame timing, and load waits. Keep normal driving UI focused on the journey.

Agent verification: conduct cold- and warm-cache runs, the comparison between separately selected original/remastered packages, and the interruption/recovery exercise. Record startup time, p95 frame time, streaming-related long frames, transferred bytes, and live-resource counts. Explain backend or browser limitations. The predefined M3 budgets must pass or remain an explicit blocker; do not relax them silently to achieve a green report.

## Interdependencies and sequence

| Area | Requires | Can proceed independently of |
| --- | --- | --- |
| A Skill and approved overlays | M2 IDs, normalized build and supplied references | C chunking, D scheduling |
| B Upgrade sample | A skill/override mechanism and agreed targets | C/D, using local assets |
| C Chunk builder | M2 content inventory and manifest contract | B artistic work |
| D Loader lifecycle | C manifest/chunk contract; synthetic chunks initially | B final assets and C final packaging |
| E Integrated demo | A through D independently verified | Full-route finish |

Sequence: establish approved-output, live cab binding, chunk and audio integration contracts; develop A/C/D using fixtures; export the accepted art sample and refine B through the skill; then run E with real saved assets. Packaging is reproducible for fixed approved inputs; creative authoring is iterative. Evaluate real asset costs before extending art work across the whole route. Sol agents implement standalone areas, with root reviewing their verification, contract boundaries and the integrated browser result before committing each work area.

## Completion and demo script

- [x] All technical budgets pass; visual and listening acceptance remains with Arthur.
- [x] Open a cold-cache session and begin driving before all scenery is downloaded.
- [x] Compare original and remastered station/cab viewpoints under documented settings.
- [ ] Compare original/remastered sound during the same drive and hear continuous, balanced audio across environmental and streaming transitions.
- [x] Drive across chunk boundaries without visible gaps or operational changes.
- [x] Observe loading/unloading in the optional development overlay.
- [x] Trigger a controlled delivery interruption, recover, and continue the same session.
- [x] Supply comparison captures, request traces, resource/performance results, reimport proof, and a runnable build.

Incremental delivery demonstrates resource management and avoids a complete startup content package. It does not demonstrate DRM, extraction resistance, accounts, or paid access.

## User review and continuation

Ask Arthur to evaluate the visual direction, route authenticity, cab readability, sound, loading behavior, and whether the measured asset-production effort is acceptable. Agree the final short-route boundary and the assets that need further work before release.

Pause here. Revise the sample and delivery behavior as needed, then repeat affected checks. Begin [Milestone 4](04-short-route-release.md) only after explicit acceptance or instruction to continue.
