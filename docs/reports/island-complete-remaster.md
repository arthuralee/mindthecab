# Island Line three-stop remaster completion

Current visual follow-up: the [lightweight softening pass](island-softening.md) retains this geometry and source imagery, with cached image smoothing and anti-aliasing. The byte-identical images and measurements below describe the preceding checkpoint.

The selected local service remains **Sheung Wan → Central → Admiralty**. Its remastered scenery now covers **200–2350 m**, including the original station layouts, both connecting tunnels and the siding approach to Admiralty. This is a source-faithful presentation candidate; it does not extend the service to Quarry Bay.

## Layout and identity correction

Arthur identified that the earlier conceptual study had moved the first platform/screen doors to the right and replaced station-specific walls with a generic reference-inspired room. The original BVE station meshes and matching in-game views confirm left-hand platforms at all three stops. The new candidate uses those original meshes and their exact imported world placement. The BVE-to-glTF X reflection is preserved explicitly; raw coordinate signs are not used as a substitute for browser review.

The original Sheung Wan wall artwork, Central red panels, Admiralty blue panels, station lettering, platform floor patterns, signs, advertising, passengers, portal shapes, source track curves/grades and decorative railway details remain. Every station texture is copied byte-for-byte from the converted original, including alpha cutouts. No reference photograph, concept bitmap, generic station, new lettering or AI-generated replacement texture is substituted.

The remaster changes material response and adds source-aligned dimensional running rails, concrete sleepers, raised platform-edge detail and screen-door framing. The existing PSD texture quads are partitioned into fixed headers/pockets and paired leaves, retaining their UVs. Panels slide only at their own operational stop. Their movement and travel are authored approximations inferred from the repeating source artwork, rather than surveyed hardware.

## Saved content and reproduction

- Authoritative saved candidate: ignored `reference-content/remaster/candidates/island-source-v1/`.
- Explicit authoring: `npm run export:island-remaster`. It consumes the imported source, adds direct-authored geometry/material changes, retains original textures and copies the saved cab. It invokes no image generation or browser rasterization.
- Mechanical packaging: `npm run build:remaster`, then `npm run build:library`. The default remaster builder now selects this complete saved candidate. Use `REMASTER_APPROVED_DIRECTORY=reference-content/remaster/approved npm run build:remaster` only to reopen the legacy conceptual export.
- Integrity: `npm run verify:remaster` and `npm run verify:library`. Normal packaging validates saved output hashes, exact source placement/dependency locks and contiguous ranges. Source station textures and every covered source placement are explicitly verified in the authored chunks.
- The independent Island package keeps its own namespace, route/train identities and immutable delivery URLs. Original launches and the legacy procedural `?look=study` checkpoint remain available.

The saved candidate contains 15 chunks and 90 paired PSD bays. Static details are batched by material and each chunk has one binary geometry buffer; this reduces station mesh counts and decode stalls while retaining the original vertices and UVs. The dimensional cab is retained verbatim from the saved M3 export; operating service/train data, timetable, safety semantics, source recordings and the existing audio mixer are unchanged. Scenery does not own train audio buffers.

## Review evidence and remaining limits

Matching cab-hidden station/approach screenshots are saved under `reference-content/evidence/island-complete/source/` and `after/`. The browser check also drives the complete service, checks stop-specific door state and station lighting, captures arrivals and results, and resets for replay. Its `views.json` and `journey.json` retain actual browser, build IDs, performance/resource reports and any errors.

This candidate retains low-resolution legacy station artwork, advertising and passenger cutouts. These are intentionally preserved identity assets; material changes do not reconstruct missing photographic detail. PSD movement is approximate. Source signals remain decorative with the existing authored training scenario. The retained cab and source train audio retain their previous compatibility limitations. User visual/gameplay/listening acceptance is still pending; a successful build or drive does not grant artistic approval.

Arthur's subsequent visual feedback sets the next priority: perceived realism with a scrappy 80/20 pass, rather than exhaustive texture upgrading or historical asset matching. The byte-for-byte texture retention above describes this checkpoint, not a requirement for future art. Preserve station layout and recognizable identity while replacing or simplifying poor imagery where it dominates the driving view. The current screenshots suggest prioritizing the large bright photo advertisements and repeated passenger cutouts, then broad surface treatment, lighting and contact/depth cues. Cab and station-dwell views deserve more attention than small props passed at speed. Test a representative station/tunnel treatment before applying it across the route; avoid a route-wide texture audit or indiscriminate upscaling.

The remaster skill now requires source layout/identity preservation and matched original/remastered approach and stopping views before expanding a sample. Source-study approval remains separately recorded from this new candidate's status.

## Verified local candidate

- Independent outer build: `c352037db76b2a6bfdcb`; delivery build: `2e7afa157ea735b0179dda14`; saved remaster input: `239b986c62b4ce623781cf02`. Source build remains `2b6ba42ef1adc6ecd9f1`. Physical independent package: 17,481,712 bytes. The saved cab was checked byte-for-byte against its original saved export.
- Chrome **156.0.8078.47**, WebGL, **1920 × 1080**, cold cache with **25 Mbps / 50 ms RTT**: driving ready **6,995 ms**, initial application/content transfer **15,071,367 bytes**, traversal p95 **17.5 ms**, longest streaming frame **26.3 ms**, **zero** streaming frames over 100 ms. Warm reload ready **1,913 ms**.
- Peak measured JS heap **124,984,805 bytes**, base decoded textures **24,579,072 bytes**, decoded audio **43,798,864 bytes**. All recorded M3 reference-machine budgets passed. These are local measurements, not guarantees for other computers.
- Full production browser journey completed all three stops at **235 s**, **2271.941940768623 m**, matching the source headless replay. No browser/content errors. The earlier full motion run verified each stop's own moving leaves and lighting, completion/results and replay; final views also verify repeated streaming disposal without mesh, material or texture growth.
- Unit suite: **174 tests in 34 files**. Type checking, strict remaster-tool type checking, production build, remaster/library hash and source-artwork checks passed. Original/remastered library sessions remain isolated in their own asset namespaces.

Local demo: `http://127.0.0.1:4174/?service=island-line-remastered-a246-remastered`. This is a local preview, with no public deployment. After restarting tools, use `npm run preview -- --port 4174` following the build.
