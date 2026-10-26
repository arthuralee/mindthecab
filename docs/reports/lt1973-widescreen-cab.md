# LT1973 widescreen cab feedback — 25 October 2026

The Piccadilly service now offers a separate **London Underground 1973 Stock · Remastered cab**. The original train family is retained. The saved cab generatively expands the source square artwork sideways, lowers the desk, and extends the upper frame so it does not end abruptly inside a taller game viewport. Its window is actual alpha transparency over the live route, including the bridge above Baron's Court.

## Source, saved assets and generation

The edit reference is the original LT1973 `panel.bmp` conversion, SHA-256 `d5b6a107393b88d12ac429647fbadedb466bc8423d9993ee15cbd935d0c17ef9`, 1024 × 1024. Source credits remain those bundled with the downloaded train: compilation/configuration Tom Beevers, cab photographs Chris Cobley, recordings Video125 and John Owen. Those credits are retained in candidate provenance; generated appearance is a new interpretation rather than a measured reconstruction.

Research included [Tubeprune's 1973 Stock description](https://trainweb.us/tubeprune/73%20tube%20stock.htm) and the historical [GEC Traction document, printed cab photograph on PDF page11](https://www.steane.com/images/documents/GEC%20Traction/Vehicles%20for%20London%20Transports%20Deep%20Tube%20Lines%20equipped%20by%20GEC%20Traction.pdf). The source cab photograph remains the edit reference. Research images were not copied into runtime scenery or the window.

Two edits used the built-in `image_gen.imagegen` tool, with transparent-background output. No CLI/API fallback was used, and normal builds do not generate images.

| Saved candidate asset | Dimensions | SHA-256 | Role |
| --- | --- | --- | --- |
| `reference-content/remaster/candidates/lt1973-wide-cab-v1/cab.png` | 1672 × 941 | `aa24f1accda01e6520519780af019ac6a93230b0cf7f1258b50f2cc6220c5144` | Initial widescreen/lowered-console candidate; retained as revision history |
| `reference-content/remaster/candidates/lt1973-wide-cab-v1/cab-tall-v2.png` | 1448 × 1086 | `62fa9f97de3c9946850c6712116d290dcefca2424da111bbdf02a1b6e8e05a53` | Current upper-frame outpaint; 1,290,462 encoded bytes |

The exact prompts are saved beside them as `generation-prompt.txt` and `generation-prompt-tall-v2.txt`. `candidate.json` records both prompts, source/reference hashes, actual tool output paths, dimensions, mapping coordinates and review evidence. `candidate-wide-v1.json` retains the previous mapping. Tool output dimensions differed from the requested sizes; packaging uses the inspected actual outputs.

## Implementation and ownership

The shared typed Panel2 contract now retains `Center`, `Origin` and visible bounds. The camera projects the track through the same optical center and focal scale used by the cab artwork, including resize. Existing packages without this optional metadata retain their current camera. This corrects the earlier mismatch where the world horizon lay behind the dashboard.

For this outpainted cab, optional `fit: width-bottom` scales from image width and anchors its lower edge. The taller frame fills a 4:3 game plane and extends above a 16:9 plane, preventing floating upper pillars while retaining the lower controls. This leaves the existing global game-frame policy unchanged. Source artwork is never stretched independently of the camera.

The publisher consumes saved art and exact source-bound mappings. It authors an exact 0–100 km/h SVG dial face and uses the original live speed needle/sweep and typed door-closed subject. The generated image contains no baked needle or counterfeit scenic view. The final mapping uses dial center[712,868],radius56.3, door indication[368,967], and optical center/origin[724,574.46].

`tools/lt1973-remaster/publish.ts` builds a self-contained schema-2 train family `lt1973-remastered`, variant `train-lt1973-remastered`, with `remasterOfTrainIds: [train-lt1973]`. All three original Piccadilly route pairings remain selectable through the standard library-derived launch IDs. The train's handling, source formation, motor tables and 40 recordings remain unchanged; no route is duplicated. Candidate imports and remaster notes remain separate, with `REMASTER.md` at family and variant scopes.

Activation verifies the staged manifest, all pinned files and owner dependency boundaries, checks live catalog/owner hashes for concurrent changes, and retains a recoverable backup. Corrupt, stale and forced-failure cases have tests. Regular packaging only consumes saved assets; generation is never part of publication.

## Rail gap correction

The user's later report identified missing track at 68,500–68,775 m. This was a separate source-conversion defect, exposed by the improved view. Malformed optional mesh vertex components caused entire authored curved rail meshes to be omitted. The shared recovering parser now follows the native zero-coordinate default while retaining vertex indices. The scoped original-route repair restores 1,672 placements across three variants, including 44 in the first gap per variant. See [the rail recovery report](piccadilly-rail-recovery.md).

The repair preserves operational track alignment, stops, timetable, signals, all existing placements and every train. Saved import intermediates and their audits were refreshed so ordinary republishing retains the correction. A guarded family-only activation preserved the catalog and all 16 unrelated owner manifests.

## Verification and review

Focused projection, layout, publisher, source-recovery and package tests pass; TypeScript validation passes. The production build is saved in `reference-content/evidence/lt1973-remaster/build.log`. Canonical verification covers 259 authored launches, 17 families and 80 variants; the additional remastered train pairings are derived by the library.

The actual in-app browser was inspected at dwell and during a normal-control departure. The final upper frame is continuous, the speed needle and door indication respond, and the formerly absent curved rails were observed on the approach into the tunnel. The saved screenshot, `reference-content/evidence/lt1973-remaster/rails-restored-tall-cab.png`, was captured farther along inside the tunnel. `semantics.json` verifies all three inherited route pairings, identical source operating fields and identical train audio bytes. Projection tests cover 4:3 and 16:9; the observed visual check covers the user's current browser panel, not every possible display.

The user praised the widescreen appearance and requested the upper-frame extension and rail repair. Arthur subsequently accepted the saved cab and requested removal of the original 1973 Stock on 25 October 2026. Current status is **accepted; sole 1973 Stock player offering**; see [retirement evidence](lt1973-retirement.md). The existing native ATS/rain/wiper, daylight and needle-damping limitations remain. No new audio treatment or listening acceptance is claimed.
