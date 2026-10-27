# C341 photoreal cab — 26 October 2026

**Later authorized handling correction:** The retained remaster now uses a source-bound authored acceleration profile: progressive notches up to 1.0 m/s², with higher-speed taper. This supersedes earlier unchanged-handling statements while retaining cab, camera, brakes and source recordings. Full-power 0–80 km/h is 29.72 s in the level-track benchmark. Production train version is `v-df32715e37497299b2e3`; see [C341 realistic handling](c341-realistic-handling.md) for calibration limits, checks and backups.

**Later retirement:** Arthur requested the remastered C341 as the sole player offering after the viewpoint correction. The original is now privately archived, and its stable Nankang service link selects the remaster. This supersedes original-availability statements below, which describe the authoring checkpoint. See [C341 retirement](c341-retirement.md).

The C341 now has a separately selectable **[Remastered] TRT C341 · Photoreal cab** in the standard library. The original train remains available. The new view lowers the console, fills the game width and exposes the live route through a broad transparent windshield. No runtime code, route scenery, train handling or source recordings changed in this work area.

**Current viewpoint after alignment feedback:** −0.45 / 2.50 / −2.50 m. Arthur reported the rails too far right through the cab on 26 October; the remastered eye moves 40 cm right using `presentation.cameraEye`, retaining a slight left seating position. This supersedes the initial −0.85 m lateral position described below. Pitch, lens, panel projection, source cockpit data, artwork, instruments, audio and all route data/brightness remain unchanged. The saved publisher retains the correction. Visual tuning awaits user driving review.

The corrected build is `12a7ce85c45b1cad0b9ddc37`. Five focused publication/preservation tests and typechecking pass. Existing train/panel/art/audio pins compare exactly; only two remaster notes and camera presentation change. The catalog and all 16 other owner manifests retain their activation-snapshot hashes, including concurrent F Line work. Canonical verification passes 471 launches, 17 families, 103 variants and 15,444 pinned files. Visible Codex comparison at 352.5 m, moving inspection through 1448.3 m, and an ordinary installed service launch cover alignment and continued cab rendering; this is not a new full-service drive. Evidence: `reference-content/c341-viewpoint/`; scoped previous-owner/catalog backup: `reference-content/c341-publication/backup-ZXNKZQ/`. No decoded resource cost is added. The temporary port-4192 preview was stopped after delivery.

## Saved candidate and appearance

The old legacy renderer uses a 480 × 480 canvas for the 480 × 440 source panel, with contain fitting. Its narrow window, tall dark console and side masks restrict the exterior view. The replacement uses a saved **1448 × 1086 RGBA** image with the existing width-bottom fit and source-panel projection. Camera eye offsets remain **−0.85 / 2.50 / −2.50 m**, with zero camera pitch; the saved principal point is registered to the new windshield. The route remains the same original Nankang service.

Built-in ImageGen produced the photorealistic cab from the source panel's layout and an [official Taipei Metro photograph](https://www.metro.taipei/News_Content.aspx?n=30CCEFD2A45592BF&s=1E22F5D75F55CA26&sms=72544237BBE4C5F6) as a material/construction reference. That photograph does not establish exact C341 hardware. This is an interpreted remaster, not a surveyed reconstruction. The photo's person and exterior are absent from the saved cab. The generated RGBA pixels and alpha remain unchanged; exact instruments are separate declarative SVG assets.

- Saved art: `reference-content/remaster/candidates/c341-photo-cab-v1/cab.png` (1,313,568 bytes), SHA-256 `5082e2b03da5280ee846a81699a6c5caf8f423eb7abf2bd4e159db10ddc507f9`.
- Source locks, reference hashes, exact prompt, output identity, instrument coordinates and runtime review: the same directory's `candidate.json`.
- Versioned prompt: `tools/c341-remaster/photo-prompt.txt`; built-in `image_gen`, with `transparent_background: true`. Packaging never regenerates the image.
- Full-window matte: the central viewing corridor has alpha at most **1/255**, transmitting at least 99.6% of the live world. Most pixels are exactly zero alpha. No baked scenery, opaque glass, tint or reflections obscure the exterior.

Measured fully transparent area, using the actual native canvas fit and cropping:

| Game frame | Original cab | Remastered cab |
| --- | ---: | ---: |
| 4:3 | 24.7% | 54.1% |
| 16:9 | 18.5% | 44.8% |

This measures geometric alpha-zero area, including the original canvas's clear bottom strip; it excludes HUD coverage and does not claim that source tunnel scenery is brightly lit. The reported in-app browser frame received actual visual review. Widescreen cropping was checked mechanically through the saved alpha and shared projection/fit tests; a separately resized live browser was not captured.

## Live instruments and preserved content

Generated art supplies blank gauge housings. Directly authored scales and existing typed bindings supply the live instruments:

- Speed: source **0–87 km/h**, −125° to +125° sweep, with a matching live three-digit km/h display.
- Pressure: source **0–1200 kPa**, −130° to +130° sweep. The face labels show bar (0–12); the yellow main-reservoir and red brake-cylinder pointers retain the source's two pressure subjects.
- Door indicators retain the established source closed/open state semantics. The physical controller/switch artwork is static; it does not imply a new operating system.

The train document is semantically identical after restoring only its original ID/name. Original formation, mass, acceleration curves and recovery diagnostics, notches, delays, brakes, devices and motor tables remain intact. All **13 source audio assets** are byte-identical in the self-contained sibling owner. The legacy panel data and original media remain included. Source ATC/plugin, damping, missing recordings and optional source-scenery limitations remain as disclosed in the original import report. No sound remastering occurred.

## Standard package and publication

- Source family/configuration: `train-trt-c341` / `train-trt-c341`.
- Remastered family/configuration: `trt-c341-remastered` / `train-trt-c341-remastered`.
- Exact compatibility: `remasterOfTrainIds: ['train-trt-c341']`; the one original Nankang pairing is inherited without copying or changing its route.
- Derived launch: `compatible:route-1125d40684657d16:train-trt-c341-remastered`.

`tools/c341-remaster/publish.ts` consumes saved files, validates original and candidate hashes, checks actual alpha, owns every dependency, and packages pinned `REMASTER.md`, import reports, candidate and `approval.json` evidence. It rejects stale catalog/owner snapshots and corrupted outputs. Activation copies only the new train family and atomically switches the merged catalog, retaining a recoverable private backup.

The final activation reconciled the **current** library after concurrent publication: all **471 authored launches, 16 existing owner manifests, existing route/train entries and the default launch** remained unchanged. Canonical verification passes **471 authored launches, 17 families, 103 variants and 15,168 pinned files**; compatible train launches are derived separately. The new family has 43 pinned files / 5,482,310 bytes. Backup: `reference-content/c341-publication/backup-VriXzy/`; activation/preservation evidence: `reference-content/c341-publication/activation.json`.

## Verification and review status

The visible Codex browser compared the original and remastered cab at Kunyang, chainage 0. The new windshield clearly exposes rails, platform details and tunnel geometry. Ordinary doors, power and brake controls were exercised. Runtime evidence records movement at **415.38 m / 69.24 km/h**, with live speed digits and closed-door indication; a later stopped report is at **1374.60 m**, with **502.3 kPa brake-cylinder / 898.5 kPa main-reservoir pressure**. Reports contain no package, world or audio errors, and 25 decoded audio buffers. This is bounded cab/control evidence, not a new complete 11-stop replay or native ATC equivalence test.

The normalized cab reports eight loaded images, ten prepared images and **13,100,928 decoded bytes** across raw and prepared canvases (about 12.5 MiB). The generated PNG is about 1.25 MiB on disk. Exact image and reviewed panel hashes are checked again before activation; adding review provenance does not alter the reviewed artwork or panel.

All **19 focused tests** pass, covering C341 preservation/publication, shared cab layout and panel projection. Typechecking, explicit preview-tool typechecking and the production build pass. The initial compatibility-test run also reproduces the existing retired Tsuen Wan/A246 launch expectation in `train-compatibility.test.ts`; that unrelated assertion was not changed or treated as a cab failure.

Saved evidence under `reference-content/c341-publication/evidence/` includes `before-kunyang.png`, `after-kunyang.png`, `installed-cab.png`, `moving.png`, `braked.png`, `runtime.json`, `braked.json`, `visibility-comparison.json`, test/build logs and activation output. After activation, the Codex browser also selects `[Remastered] TRT C341 · Photoreal cab` alongside the retained original in the ordinary train selector and launches its installed service. Source media, generated images and captures remain intentionally uncommitted. Tooling, prompt and tests are committed separately from publication evidence.

**Status: runtime reviewed; awaiting user visual/driving review.** Integrity and packaging do not approve the artwork. The original C341 is retained. The next step is user review of this exact saved candidate before any retirement or further appearance changes.
