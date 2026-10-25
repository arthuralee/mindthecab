# Island Line lightweight image softening

Arthur requested an 80/20 pass and steered it toward simple blurring/resampling instead of new poster, passenger or station assets. This candidate retains the source imagery, three-stop geometry, platform sides, moving doors, saved cab, operations and audio from the source-faithful Island Line checkpoint.

The treatment applies a shared recipe to 15 small, prominent images: advertisements, passenger cutouts and the three main station wall graphics. Images receive 2× Lanczos resampling followed by a Gaussian blur of 0.9 output pixels (0.45 source pixels). This softens existing stair steps without inventing detail. Passenger materials use alpha blending for soft cutout edges. Photo/crowd material gain is reduced to 0.8 so these images attract less attention. Operational signs, screen-door masks, cab bitmaps and large images are excluded from the image recipe.

The renderer applies trilinear filtering with 8× anisotropy to the remastered scenery, plus a lightweight FXAA camera pass for geometric edges. The FXAA pass does not process the HTML HUD; original selected packages keep their existing rendering. The 3D cab is unchanged, though it participates in camera anti-aliasing. Original comparison detaches FXAA.

## Reuse and conversion boundaries

Authoring effort is a shared policy, not a station-by-station task. `src/remaster/imageTreatment.ts` selects small photo/wall imagery by asset class and size, without a station list. The explicit helper `tools/remaster/soften-island.ts` works on saved glTF groups, caches transformed PNGs by source-image hash, recipe and Sharp version, and records input/output hashes and dimensions. Repeating the current pass produced **15 cache hits**. Longer routes add automated file/reference processing; shared images do not require repeated art work or repeated image processing.

The helper checks the input candidate's source build before creating its output. It does not run source conversion, rebuild all library routes or overwrite the input candidate. This keeps the work separate from the bulk conversion running concurrently. The default source manifest/candidate are the current Island Line; `REMASTER_SOURCE_MANIFEST`, `REMASTER_SOURCE_DIRECTORY`, `REMASTER_EXPORT_DIRECTORY` and `REMASTER_IMAGE_CACHE` allow reuse with compatible saved route candidates. A new route family may need a small asset-class naming rule; it should not need individual station matching.

## Saved output and commands

- Source checkpoint: ignored `reference-content/remaster/candidates/island-source-v1/`, retained intact.
- New saved candidate: ignored `reference-content/remaster/candidates/island-softened-v1/`.
- Shared cache: ignored `reference-content/remaster/image-cache/soften-v1/`.
- Explicit treatment: `npm run soften:island-remaster`. Sharp uses the bundled dependency runtime; `REMASTER_SHARP_MODULE` can select another installed Sharp module.
- Mechanical packaging: `npm run build:remaster`; this now defaults to the softened saved candidate and invokes no image processing. The independent Island package can then be relocated with `buildIndependentRemaster` without rebuilding the rest of the library. `npm run build:library` remains the general library build after the bulk converter is ready.
- Integrity: `npm run verify:remaster`. It checks source identity textures against either their original hash or their explicitly recorded softened counterpart, and still verifies source placements, resource hashes, dependency closure and door/cab bindings.

Evidence is saved under `reference-content/evidence/island-softening/`: matching normal-cab views in `before/` and `after/`, repeated streaming cleanup checks, and the full production performance replay. The saved `softening.json` and `approval.json` carry the recipe, exact files and pending user-review status.

This is deliberately a modest softening pass. Small photographs still contain little information and the original passenger arrangement/repetition remains. It reduces harshness rather than making the route photographic. Those limits should guide any later exception work instead of triggering an exhaustive texture remaster.

## Verified candidate

- Independent outer build `f8d1167738acbb196e38`, delivery `cbb6711d4d386999a5970f42`. Physical package 19,069,431 bytes. Geometry buffers and the saved cab remain byte-identical to the source-faithful input.
- Chrome **156.0.8078.47**, **1920 × 1080**, cold cache, **25 Mbps / 50 ms RTT**. Driving ready **7,226 ms**; initial application/content transfer **16,102,045 bytes**. Full-journey p95 **17.4 ms**, longest streaming frame **25.5 ms**, zero streaming frames above 100 ms. All recorded budgets passed.
- Peak measured JS heap **126,223,388 bytes**, decoded base image storage **26,946,560 bytes**, decoded audio **43,798,864 bytes**. FXAA adds a full-screen render pass; the frame measurement includes its cost.
- Full production replay served all three stops and completed at **235 s**, **2271.941940768623 m**, matching the preceding candidate. No page errors. Matching normal-cab views and repeated camera/chunk cycling passed without mesh, material or image-storage growth.
- Current workspace suite: **181 tests in 39 files** passed, including the concurrent bulk-conversion tests. Type checking, strict helper/tool type checking, image/input/output hash and dependency verification passed.

Local preview: `http://127.0.0.1:4174/?service=island-line-remastered-a246-remastered`. Candidate remains pending user visual review.
