# Island Line screen doors at every passenger station

The user requested screen doors throughout the full remastered Island Line on 25 October 2026. This content-only follow-up extends the existing `island-line-full-remastered` variant in the `island-line-remastered` family. It retains the complete **0–7900 m** source service, its nine passenger stations and the turn-back siding, and reuses the unchanged `a246-remastered` train. The original route family and accepted three-stop remaster are retained.

## Changed coverage and appearance

The source-derived doors at Sheung Wan, Central and Admiralty are retained. **240 paired door bays** are added to Wan Chai, Causeway Bay, Tin Hau, Fortress Hill (source ID/name `fortrnees-hill` / “Fortrnees Hill”), North Point and Quarry Bay. This gives **330 pairs** across all nine passenger stations. The siding has no passenger platform and receives no screen doors.

The added doors reuse the original sharp `psd_001.bmp` mask and the existing remaster's surface treatment, fixed header, pockets, paired sliding leaves and dimensional metal posts. New screens sit at the existing platform-edge datum, 1 m above rail level and 3 m high. Their five bays per 25 m module extend the existing artwork-derived door rhythm. Passenger cutouts remain behind the new screens. No station wall, platform side, stairway, source object, track alignment or operating data is moved or removed.

Four added stations have right-hand platforms: Wan Chai, Fortress Hill, North Point and Quarry Bay. Causeway Bay and Tin Hau retain left-hand platforms. The screen geometry is mirrored to these source-reviewed sides, with matching face winding/normals. The 48 source station placements retain their original world transforms, following the authored curves and grades. All six new platform runs are contiguous and cover their source station-mesh envelopes.

These six station installations are an explicitly requested artistic retrofit of the legacy route, not a claim that the source depicted them or a surveyed historical reconstruction. Door pitch, opening width and travel remain approximations following the first three stations' source artwork; precise alignment with an exterior train's individual doorways is not claimed. Stop-specific opening uses existing saved platform-door bindings and the existing operational stop/door state. The scanner keeps all screen doors closed; opening/closing must be checked in normal service.

## Saved assets and publication

The authoritative candidate is ignored `reference-content/remaster/candidates/island-full-screendoors-v1/`, derived from the saved `island-full-softened-v1/` candidate. Existing geometry buffers, source images and first-three-station assets are retained. New geometry is appended in **12 chunks**, adding **165,984 bytes** of geometry before family-level deduplication. Exact source-image, base-candidate and output hashes, source-placement mappings, station coverage and authoring-tool versions are retained in `screendoors.json`, `provenance.json` and `approval.json`.

Explicit authoring: `node --import tsx tools/remaster/add-island-doors.ts`. It requires a fresh output directory, verifies its saved base and source service, and adds geometry using the existing mask. It neither generates images nor changes the input candidate. Source/output paths may be selected with `REMASTER_SOURCE_DIRECTORY` and `REMASTER_EXPORT_DIRECTORY`.

Mechanical publication: `node --import tsx tools/remaster/full-island.ts` stages the saved screen-door candidate by default. Review the stage, then use `node --import tsx tools/remaster/full-island.ts <work-directory> --activate`. The publisher includes the selected candidate's report and `screendoors.json`, verifies the existing source locks and immutable outputs, rechecks the live catalog/manifests and retains a recoverable snapshot. It replaces only the remastered route family and reconciled catalog. It never regenerates art or changes train owners.

## Unchanged content and review status

The baseline [full-line remaster report](island-full-remaster.md) describes retained source imagery/softening, station lighting, rail/sleeper/platform detail, source operations and compatibility limits. Track geometry, placement transforms, stops/IDs/times, signals, backgrounds, markers, announcements, cab, handling and all recordings remain unchanged. The source's estimated timetable, optional missing media/decorative objects and native-plugin limitations remain disclosed in the per-variant import reports.

The preceding full-line appearance was welcomed by the user; this new screen-door installation remains **awaiting runtime and user review** in its saved approval metadata. Export and integrity checks do not grant approval. No runtime code, schema, renderer, operational algorithm, appearance selector or audio treatment is added for these doors.

Verification evidence is recorded under `reference-content/evidence/island-screen-doors/`. The final checks and their actual coverage are documented below after review; no new listening acceptance or complete operational journey is implied.

## Verified local candidate, 25 October 2026

- Mechanical comparison confirms all pre-existing PNGs and geometry buffers are byte-identical, all existing meshes/materials/accessors and source nodes/transforms are preserved, and the original 90 bindings and lighting settings are unchanged. **41 of 53 scene files** remain byte-identical; only the 12 scenes containing added hardware change. Eight 25 m modules per new station provide contiguous 200 m platform runs.
- Matching **1920 × 1080** normal-cab images were captured before/after at 3000, 4100, 5100, 5800, 7000 and 7800 m. Wan Chai's right-hand and Causeway Bay's left-hand installations were visually reviewed, together with representative later stations. Existing advertisements, passengers, colours and source platform geometry remain visible behind the screens; no artwork is replaced.
- Chrome **156.0.8078.47** verified stop-specific opening at **all six new stations**, with other stations' door targets/fractions closed. Closing was verified at **Wan Chai and Causeway Bay**, covering both platform sides, after their source dwell. A normal-control Wan Chai departure drove through the next scene/tunnel boundary to **3295.3 m** with no asset, page or audio errors.
- That bounded local development-preview motion check measured **17.4 ms p95**, **68.2 ms** longest streaming frame and **zero** streaming frames over 100 ms. Peak sampled JS heap was **159,063,277 bytes**. Matched six-station views increased peak scene mesh count from **510 to 606**. These are local measurements without network throttling or forced GC, not full-route driving/performance certification.
- A complete inspection-camera sweep of **0–7900 m** at 500 m/s completed in **15.934 seconds**, with **three** route chunks resident at peak, at most **670** scene meshes, and no asset/page errors. Simulation time stayed at zero; this is a scenery-residency check, not an operational journey.
- Targeted source/layout/range/door-module verification passed **13 tests**. Strict offline-tool typechecking passed. Canonical family pin/dependency checks and activation reconciliation are retained in the private stage/activation record. Original route/train families and the accepted three-stop variant are verified unchanged before scoped activation.

Repeat comparisons with `REVIEW_MODE=before BASE_URL=<current-base-preview> node tests/browser/island-screen-doors.mjs`, then run the normal candidate opening/closing/motion checks with `BASE_URL=<candidate-preview> node tests/browser/island-screen-doors.mjs`. `SCAN_ONLY=1` selects the complete camera sweep. Saved reports and clean PNG captures are under `reference-content/evidence/island-screen-doors/{before,after}/`, alongside `semantic-verification.json` and the eventual activation verification.

User visual acceptance of this new hardware remains pending. No complete operational journey, precise train-door alignment or new listening approval is claimed.
