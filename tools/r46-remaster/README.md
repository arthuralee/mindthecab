# Saved R46 cab candidate tooling

## Current photographic treatment

Arthur requested retaining the original photographic cab and extending it upward
on 25 October 2026. The current saved candidate is
`reference-content/remaster/candidates/r46-photo-v4/`. The original 1280×720 RGBA
pixels are unchanged below a new 240-pixel strip of photographic framing. Live
source instruments, controller sprites, MPH digits and lamps retain their source
calibration. Width-fit/bottom alignment fills supported game frames. The glass
remains transparent to the live world. This uses the existing normalized panel
renderer; no runtime code or operating data changes are involved.

`node --import tsx tools/r46-remaster/photo.ts` stages and verifies the saved
candidate; add `--activate` to publish with a recoverable previous-family snapshot
and live catalog/owner collision checks. The ordinary
`node --import tsx tools/r46-remaster/publish.ts` now publishes this photographic
treatment. Missing art or changed source locks stop packaging. Both retained
formations keep their exact original/remastered route compatibility.

`author-photo.ts <saved ImageGen PNG> <new candidate directory>` is a separate,
explicit authoring operation. It registers the generated upper strip to source
window edges, matches low-frequency edge colour, blends a 48-pixel mirrored source
edge guard into the new strip to preserve grain at the join, and copies the original photograph
unchanged underneath. Source imagery and generated/candidate PNGs remain ignored.
The exact generated output, source locks, dimensions, hashes, prompt description,
assembly recipe and pending user-review status are saved with the candidate.

Run `npx vitest run tests/r46-photo.test.ts` for source-pixel, geometry/calibration,
sound/handling preservation, deterministic package and conflict checks. With the
staged or installed package served, run
`BASE_URL=<preview-url> node tests/browser/r46-photo.mjs` for both formations,
original/remastered route pairings, four frame sizes, transparent upper glass,
controls and a bounded manual departure. This is not a new full-route or listening
acceptance test.

## Historical dimensional preview

The following describes the superseded candidate. `buildR46Overlay` and the
explicitly named `publishDimensionalR46` preserve its historical tooling; normal
publication uses the saved photographic treatment above. Its rejected appearance
and saved inputs remain available privately for recovery.

The historical builder packages the saved dimensional cab at
`reference-content/remaster/candidates/r46-cab-v1/` into a self-contained
`r46-remastered` train family. It reads saved assets and the installed original
`r46` family; package assembly does not run the authoring scene or image generation.
This is specialized R46 tooling, not a general remaster command.

The 25 October 2026 local candidate contains seven explicit source configuration
mappings, ten pinned saved files, 125 meshes and 17,632 triangles. Those are inspected
snapshot measurements, not constants or release targets. All configurations use
one saved cab; the publisher derives each configuration's pressure needle subjects,
ranges and sweeps from its locked source panel. Source physics, motor tables,
formation, source recordings and exterior geometry/texture data are retained.
Family-owned glTF dependency URLs are rewritten. The flat original panel and
per-configuration import reports are retained as evidence/fallback data.

Every configuration declares its exact source ID in `remasterOfTrainIds`; it
inherits the source configuration's original and remastered route pairings through
the ordinary library. Shared family names do not broaden compatibility. Assembly
checks source locks/pins, saved pins and dependency closure, local path/symlink
boundaries, unique mappings/control targets, typed subjects and source controller
ranges. It rejects stale inputs and unexpected pre-existing remaster pairings.

## Review status and limits

The saved candidate's `approval.json` says
`awaiting-runtime-and-user-review`. Packaging copies this status unchanged and does
not approve the artwork. At the start of closeout, no `reference-content/evidence/r46-remaster/`
existed; a generated note referring to that location was not review evidence.
Current runtime findings, if captured later, belong in their actual evidence/report
locations and must be distinguished from user visual/listening acceptance.

The closeout browser screenshot shows black/blank intended printed details: the
cab-number plate, timetable sheet, switch legends and gauge numerals need visual
repair/review. Instrument node diagnostics can still pass while that artwork is
missing or unreadable. The candidate is retained as a preview; no material, geometry
or export repair was performed during closeout.

The cab is an artistic dimensional interpretation of the original Panel2 artwork,
not a measured reconstruction. Lighting is fixed daytime. Decorative switches and
an inactive source telltale do not imply new operating systems. Existing native
ATS, rain/wipers, source instrument damping and source handling limitations remain;
this work does not implement them. Source exterior photographic textures remain.
Audio is copied unchanged; hash preservation is separate from listening acceptance.

The author scene's drawn PSI scale and dimensional proportions require in-game
review against the source calibration. The saved needle rotation follows the
original range/sweep with glTF coordinate sign conversion. Mechanical calibration
checks do not establish that every painted tick aligns visually. Review the normal
cab camera, source/remastered matching views, departure motion and sound before
approving or extending this candidate.

## Reproduce mechanical checks without publication

Run from the repository root:

```sh
npx vitest run tests/r46-remaster.test.ts
npm run typecheck
npx tsc --noEmit --target es2022 --module esnext --moduleResolution bundler --skipLibCheck tools/r46-remaster/publish.ts tools/content/saved-inputs.ts tools/r46-remaster/scene.ts
```

The fixture tests use temporary roots and exercise preservation, deterministic
bytes, exact compatibility and malformed candidate/source boundaries. An installed
input smoke build can also be staged and removed entirely under the OS temp root:

```sh
node --import tsx --input-type=module <<'NODE'
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildR46Overlay } from './tools/r46-remaster/publish.ts';
const stageParent = mkdtempSync(path.join(tmpdir(), 'r46-preview-'));
try {
  const result = buildR46Overlay(undefined, undefined, { stageParent });
  console.log({ buildId: result.manifest.buildId, variants: result.report.variants.length,
    files: result.manifest.files.length, inheritedPairings: result.report.compatiblePairings,
    savedCabBytes: result.report.cabBytes });
} finally { rmSync(stageParent, { recursive: true, force: true }); }
NODE
```

For a running server that already serves the installed original and remastered
families, run the bounded browser regression sequentially with other foreground
captures:

```sh
BASE_URL=http://127.0.0.1:4173 node --import tsx tests/browser/r46-remaster.mjs
```

It derives compatible launch IDs from the served catalog, verifies both original
and remastered route loads, checks source pressure calibration and all live saved
control diagnostics, exercises keyboard/mouse braking and doors, and verifies a
bounded original-route departure plus pause/resume. It never mutates simulation
state through debug APIs. Default output is ignored
`reference-content/evidence/r46-remaster/runtime/`; override `EVIDENCE_DIR` to
select another directory. `BROWSER_EXECUTABLE` selects an installed Chromium;
`HEADLESS=1` is optional for mechanical diagnostics, but actual visual evidence
should use a foreground visible page. This is not a full-route or listening test.

## Explicit authoring and publication

`author.html`, `scene.ts` and `author.mjs` are creative authoring sources. Running
`node tools/r46-remaster/author.mjs` exports a new candidate and overwrites its saved
assets/metadata; it requires the existing saved enamel material and a development
server. It is **not** a reproduction or validation step for saved reviewed bytes.
The scene/recipe and recorded prompts do not guarantee reproducible regeneration.
Do not invoke it during normal packaging or closeout audits.

The exported `publishDimensionalR46(publicRoot)` retains explicit historical
publication through the shared family publisher and writes private publication reports.
The normal CLI now publishes the photographic treatment documented above.
Unlike the temporary smoke command above, it changes live content. Before running,
follow `docs/agent-handoff.md` and `docs/content-workflow.md`: inspect current
catalog/family state, reconcile concurrent additions, preserve unrelated families,
verify all affected variants and retain the publisher's recovery snapshot. The
publisher requests preservation of unchanged families; this is not a substitute
for the shared-workspace reconciliation/activation checks. A pending candidate
may be published for preview, but remains pending user review.
