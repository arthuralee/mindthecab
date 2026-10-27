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

## Superseded dimensional study

The rejected dimensional author/export/publisher and its capture script were removed during the [script audit](../../docs/reports/script-tooling-audit.md). Saved artwork and historical review evidence remain private; the active publisher supports the retained photographic candidate. Shared pin/path/control checks now live in `tools/content/saved-inputs.ts` and have independent fixture tests.
