# Original N Judah authoring

This is original offline content authoring, not a BVE conversion or a remaster. The first milestone is an isolated four-stop westbound drive, Duboce & Church → Duboce Park/East Portal → Carl & Cole → Carl & Stanyan, with a two-car Siemens LRV4 handling approximation. The review candidate uses photographic-style cab and facade artwork; a dimensional blockout remains available for source-only tests. It uses the normal catalog, package loader, track physics and renderer. It changes no application code and never activates or uploads a library.

Run from the repository root with Node 22 and the prepared npm dependencies:

```sh
node --import tsx tools/muni-n-judah/build.ts content/authored/muni-n-judah reference-content/muni-n-judah/early-v1
node --import tsx tools/muni-n-judah/build.ts content/authored/muni-n-judah reference-content/muni-n-judah/new-photo-candidate reference-content/muni-n-judah/materials-v2
node --import tsx tools/muni-n-judah/build.ts content/authored/muni-n-judah reference-content/muni-n-judah/new-sound-candidate reference-content/muni-n-judah/materials-v2 reference-content/muni-n-judah/audio-v1
node --import tsx tools/content/preview.ts reference-content/muni-n-judah/early-sound-v2 4197 --isolated --cache-dir reference-content/muni-n-judah/vite-cache-sound
npx vitest run tests/authored-muni.test.ts
```

The output argument must be a **new directory**. Revisions use fresh saved stages; never overwrite a reviewed stage. The explicit source directory contains `plan.json` and `references.json`. The package pins both and the authoring tool graph; it records its exact extent, source references, assumptions and pending review in `AUTHORING.json`, `AUTHORING.md` and `REFERENCES.json`. Saved stage assets are authoritative for a particular review. Regeneration makes a new candidate, not acceptance of a changed one.

The optional third argument supplies saved imagegen material files. `materials.json` pins their exact hashes and complete built-in prompts. Missing, changed, duplicate or escaped files fail rather than regenerating or substituting art. Omitting the directory deliberately authors a separate flat-material blockout for code/CI checks. Current private inputs are `reference-content/muni-n-judah/materials-v2/{asphalt,siding,concrete,cab,facades}.png`; the first three surfaces are retained from v1. They are generated photographic-style artwork, not photographs/scans of the actual location. Actual output dimensions are recorded independently of requested dimensions. The complete saved textured stage runs without authoring inputs or external requests.

The cab follows the R46/1973/C341 photo-cab pattern: saved RGBA artwork with real window alpha, standard normalized cab primitives, and width-fit/bottom alignment. `cab-layout.json` positions exact MPH digit strips and door-status layers in the generated console's display. `photoCab.ts` reuses the established C341 digit/lamp artwork helpers, verifies the windshield is transparent, and replaces the dimensional cab entirely in the photographic candidate. The physical controller, switches and wiper in this artwork are static. The main display is readable simulator information, not a full Siemens display-software reproduction. The photograph-style console is informed by SFCTA's LRV4 photographs, not a measured reconstruction of a particular unit.

`facades.png` is one rectified three-house texture sheet. Offline UV mappings select individual thirds and project them across shallow bay facets on three-dimensional building shells. These generic Cole Valley-style houses improve material/detail recognition but are not exact surveyed addresses. Road traffic and trees remain deliberately basic in this early review. The current saved review package is `reference-content/muni-n-judah/early-photo-v3/`; earlier blockout stages remain private evidence.

`tools/authored/alignment.ts` projects geographic anchors, adds quadratic corner fillets and integrates uniform shared track blocks. `tools/authored/geometry.ts` batches offline material groups and retains named cab instrument nodes. These helpers can support future original routes; the Muni-specific scene recipes and identity metadata stay here and in the authored plan.

The route shape is transcribed from SFMTA's published GeoJSON. Four published stop coordinates anchor stopping positions. Rounded route geometry, inferred portal boundaries, approach grades, streetscape/building forms and cab layout are early visual approximations. The tunnel has an approximately 3% westbound climb. Timetable, speed restrictions and acceleration/braking are authored preview parameters, not verified operating instructions. The shared brake pressure model is a gameplay abstraction rather than a claimed LRV4 hydraulic/electrical subsystem model. This milestone includes no ATC, deadman, junction routing or road conflict simulation. Traffic is static, as requested.

The optional fourth argument supplies saved recorded audio. The first photographic milestone was silent; following the user's driving review, `early-sound-v2/` adds seven actual Siemens recording excerpts for traction, running, braking, doors and horn. `audio-clips.json` pins original recordings, selected times and treatments; `audio.json` pins the preparation report and authors existing sound roles, motor curves and tunnel reflection. No announcement assets or bindings are added. The original `references.json` records the earlier deferred research; the audio plans and owner `AUDIO-PROVENANCE.json` record the subsequent sources. Omitting the audio directory still authors a deliberately silent candidate.

Prepare recordings separately, once, into a fresh directory:

```sh
node --import tsx tools/audio/prepare-recorded-clips.ts reference-content/muni-n-judah/audio-research content/authored/muni-n-judah/audio-clips.json reference-content/muni-n-judah/new-audio reference-content/muni-n-judah/audio-cache
```

This needs FFmpeg and the existing FLAC encoder dependencies. Packaging only verifies and copies the saved clips; it never downloads, transcribes or regenerates them. `tools/content/recorded-train-audio.ts` validates hashes/native FLAC metadata and builds shared motor tables. Running sound binds both run0 and run4 so the ordinary player and replay select the recorded layer. Braking fades to zero at rest. Door sound accompanies the existing state change rather than imposing a physical closing delay. Platform/doorway perspective, short loops and speed pitch are initial approximations awaiting listening feedback. Recording URLs do not establish redistribution rights; clearance is separate from this local review. No magnetic-pickup recording or synthesized speech is shipped. See [sound evidence](../../docs/reports/muni-n-judah-train-sound.md).

## Review and evidence

### City-data visual refinement

The visual refinement uses a separate `materials-visual.json` and `visual.json`, retaining the earlier material manifest and saved candidates. Download bounded DataSF JSON extracts into an explicit private research directory: building footprints/median heights (`ynuv-fyni`, spatial field `shape`), five-foot contours (`6d73-6c4f`, `the_geom`), active street centerlines (`3psu-pn9h`, `line`) and current street trees (`tkzw-k3nq`, latitude/longitude). The worked extract covers longitude −122.456…−122.427, latitude 37.764…37.771. Preserve request URLs, raw bytes and metadata; do not assume the older archived tree feed is current.

```sh
node --import tsx tools/authored/city-context.ts reference-content/muni-n-judah/research-visual-2026-11-23 content/authored/muni-n-judah/plan.json reference-content/muni-n-judah/new-city-context.json
node --import tsx tools/muni-n-judah/build.ts content/authored/muni-n-judah reference-content/muni-n-judah/new-visual-candidate reference-content/muni-n-judah/materials-visual-v1 reference-content/muni-n-judah/audio-v1 reference-content/muni-n-judah/research-visual-2026-11-23/city-context.json reference-content/muni-n-judah/vehicles-v6
```

Preparation projects source coordinates into the retained track frame and records source hashes. `visual.json` pins the exact prepared context and alignment plan. A changed context requires an explicit new policy/candidate; assembly never fetches or rebuilds it. The scene uses footprint outlines and median heights, continuous facade projection over bay faces, photographic foliage cards, contour-derived surrounding relief, cross-street openings and distinct reference-guided portals. Rounded railway anchors require local building clearance adjustments; relative scenery relief is tied to the retained railway datum. These are authored interpretations rather than a surveyed digital twin.

`visualScene.ts` creates the Muni-specific scene recipes. `tools/authored/finish-geometry.ts` is reusable: it bakes optional linear RGB attenuation into normalized RGBA8 `COLOR_0`, welds exact attribute tuples and uses 16-bit indices where possible. It preserves UV/normal discontinuities and indexed triangle order; it does not quantize positions. Material batching, masked foliage, opaque receiver shading and compact static geometry keep the new depth/detail out of per-frame authoring work. Warm tunnel bands and vehicle/base contact shade are artistic approximations. Check performance with foreground inspector measurements and motion separately.

Saved new images under `materials-visual-v1/` are built-in ImageGen outputs; exact prompts, actual dimensions and hashes are in `materials-visual.json`. They include facade/shop atlases, foliage with true alpha, ballast, grass and sky; earlier cab/asphalt/concrete/siding are retained. Online portal photographs guide geometry and colors and are not redistributed as textures. See [visual refinement evidence](../../docs/reports/muni-n-judah-visual-refinement.md) for the selected candidate, measurements and limits.

### Saved vehicle prototypes

The original generated cars failed the requested visual standard. City builds require an explicit saved prop directory and `vehicles.json`; the old visual-scene silhouette recipe has been removed. All 42 curbside anchors now select four shared tevy CC0 models (sedan, SUV, hatchback and pickup). Original model URLs, SHA-256/size, LOD, triangle counts and authored paint are in `vehicle-sources.json`. Source GLBs and original previews remain in private `vehicle-research/`; `vehicles-v4/` and `vehicles-review-v4/` retain this four-model attempt. Arthur rejected its close-range appearance too; the current working policy points to the single-car photographic study below, not an accepted fleet.

Prepare source models once into a **fresh** directory:

```sh
node --import tsx tools/authored/static-props.ts reference-content/muni-n-judah/vehicle-research content/authored/muni-n-judah/vehicle-sources.json reference-content/muni-n-judah/new-vehicles reference-content/tool-runtimes/gltf-transform reference-content/tool-runtimes/ktx-4.4.2/KTX-Software-4.4.2-Darwin-arm64-tools.pkg/Payload/usr/local/bin
```

The explicit offline runtime contains `@gltf-transform/cli@4.2.1` and its locked SDK dependencies (core/functions/extensions 4.5.1 in this saved runtime); retain its `package-lock.json`. The KTX directory is the tools payload from the official Khronos KTX-Software 4.4.2 Darwin arm64 package, with its sibling `lib/` payload retained. No system installation is needed. Other platforms need their official matching KTX tools. Neither toolchain is required to assemble or play the saved pack.

Preparation decodes Meshopt/KTX2 offline, retains source geometry/UVs/normals/occlusion/tire maps, ground-centers the real-meter models and joins primitives sharing a material. Paint/clearcoat, lamps, trim, wheels and glass remain separate materials. Parked lamps are off; transmission is deliberately replaced with opaque reflective tinted glazing to avoid live refraction. A pinned CC0 Poly Haven *Urban Street 01* HDRI is decoded through the existing Babylon RGBE helper, exposure-adjusted and GGX-convolved with the shared environment encoder into a 128px cube. This is generic overcast London street radiance used for reflections, not photographed San Francisco surroundings. It adds no live reflection capture. Reflection ranges cover the two surface sections; diffuse irradiance is suppressed.

Pin the resulting `prepared.json` SHA-256 in `vehicles.json` before assembling a new candidate. Assembly verifies every saved file, dependency ownership and selection; it never downloads, redecodes or substitutes a vehicle. It copies each prototype once, deduplicates textures by hash and uses ordinary shared-model placements. Sources, material treatments and credits ship as `VEHICLE-PROVENANCE.json`, `VEHICLES.json` and `VEHICLE-CREDITS.txt`. Follow the six-argument city-build example above. Review close views of every model from the cab as well as performance; a large crude foreground prop is a visual failure even if the scenery and frame times pass. See [replacement evidence](../../docs/reports/muni-n-judah-vehicle-replacement.md).

### Photographic vehicle study

Arthur also rejected the four generic models above: their body materials lacked convincing photographic detail. Do not reuse `vehicles-review-v4/` as accepted close-range car art. The current saved study replaces **only** `parked-vehicle-7` at 194 m with an Artec BMW i8 scan. The other 41 vehicles remain the rejected generic models. This deliberately tests one real photographic asset before another fleet-wide attempt; its wrap, source vehicle and lighting remain subject to visual review.

`scanned-vehicle.json` pins the original OBJ, five photographic PBR maps, source archive, license and reduction settings. Download from [Artec's source page](https://www.artec3d.com/3d-models/car), preserving the included license (CC BY 3.0; the current page also offers CC BY 4.0). Attribute Artec 3D and identify the derivative changes. The scan's original advertising wrap is retained; it is not an observed N Judah parked car. No generative photo replacement is used.

```sh
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python tools/authored/prepare-scanned-prop.py -- content/authored/muni-n-judah/scanned-vehicle.json reference-content/muni-n-judah/vehicle-photo-research/artec-source reference-content/muni-n-judah/new-scanned-car
reference-content/tool-runtimes/gltf-transform/node_modules/.bin/gltf-transform copy reference-content/muni-n-judah/new-scanned-car/model.gltf reference-content/muni-n-judah/vehicle-research/new-photo-car.glb
```

The reusable Blender 4.5 tool verifies original inputs, replaces OBJ material libraries with the explicitly pinned PBR maps, aligns the horizontal principal axis, converts units, ground-centers the scan, reduces geometry and resizes maps with original UV envelopes retained. Review front direction explicitly. It rejects unsupported multi-object/untextured scans and geometry budgets exceeded by the reduction. Preparation reports source/output hashes, dimensions, triangle counts and actual Blender version. The current official portable Blender image is the repository-documented 4.5.10 arm64 DMG, SHA-256 `cf3076fd531e74713f858830b558e71ffae7b26f104608c5c2cb2fc123535f16`; mount read-only when needed and detach after use. Native Metal initialization required running outside the filesystem sandbox on this machine; the sandboxed process crashed before conversion.

The saved first scan preparation is `scanned-car-v1/`: 5,672,461 source triangles reduced to 49,999, with the five 8192² maps resized to 2048². Its execution-tool snapshot is preserved as private source text alongside the raw research. The current tool additionally strips OBJ material-library directives before import and validates explicit budgets; it does not regenerate that saved output. The packed derivative GLB, exact preparation report and license are pinned as inputs in `vehicle-sources.json`.

`static-props.ts` supports that explicit plain GLB input, source preparation/license pins, unit scale, reviewed orientation and PNG8 re-encoding. The source retains photographic albedo, normal, metallic/roughness and occlusion; paint/glass overrides are not applied to its single scan material. `vehicles-v6/` is the saved prepared pack; `vehicles.json` pins it and selects a single `placementOverrides` entry. No original raw scan is shipped to the browser. `photo-car-review-v2/` is the current isolated library, with [study evidence and outstanding review](../../docs/reports/muni-n-judah-photographic-car-study.md). Existing full-route scenery, operational data, train and sound remain unchanged.

Use the existing route capture tool with a running isolated preview:

```sh
BASE_URL=http://127.0.0.1:4196 node tools/ui/capture-route.mjs sf-n-judah-sunset-sf-siemens-lrv4 55,425,650,1650,1850,2170 reference-content/muni-n-judah/new-review
```

Use the in-app browser for this user's visual review. The existing capture command above remains available for reproducible tooling checks. Use exact chainages from `AUTHORING.json` for later candidates. Capture ordinary launch as well as inspector views; an inspector capture alone does not prove driving. Full driving is tested separately with ordinary controls through the fixed-step simulator. Inspect screenshots for rails, portals, sightlines and cab framing. User visual/listening acceptance remains separate. Stop the preview server after reviewing unless the user requests retaining it for their drive; restart the documented command when needed.

Generated meshes, research downloads, package stages and screenshots remain ignored under `reference-content/` or `test-results/`; do not commit them. Commit only authored source inputs, reusable tooling, tests and durable reports. Publishing to the local full library or hosting requires the usual reconciliation workflow and is separate from this early isolated review.

### Ordinary vehicle atlases

Arthur accepted the BMW as a useful visual direction and requested ordinary cars. The current policy supersedes the single-placement study: `vehicles-v11/` and `ordinary-fleet-review-v1/` replace all 42 anchors with white/navy Prius and silver/burgundy Yaris variants. These combine Open Robotics' CC BY 3.0 UV meshes and photographed lamp/wheel detail with generated photographic-style paint and glass reflections. They are **not ordinary-car photoscans**. The original BMW and earlier rejected fleets remain separate saved candidates. See [fleet evidence and limits](../../docs/reports/muni-n-judah-ordinary-fleet.md).

`ordinary-vehicles/{prius-uv,prius-navy-uv,hatchback-uv,yaris-burgundy-uv}.json` pin the original OBJ and selected texture files, meters per source unit, explicit material ownership, complete built-in imagegen prompts, reference/output hashes and actual dimensions. Research, root license and original model configurations are saved under `ordinary-vehicle-research/gazebo/`. Preserve those inputs; builds never regenerate art or fetch models.

```sh
node --import tsx tools/authored/textured-obj-prop.ts reference-content/muni-n-judah/ordinary-vehicle-research content/authored/muni-n-judah/ordinary-vehicles/prius-uv.json reference-content/muni-n-judah/new-prius reference-content/tool-runtimes/gltf-transform
```

The converter accepts triangulated OBJ with UVs and normals. Source axes are explicitly Z-up/front −Y, converted to glTF Y-up/front +Z. It never opens OBJ material libraries or other external references. Every used material must be mapped; every selected image is read through the existing hash/path/symlink guards. Relative OBJ indices resolve at declaration time. Optional material `faceUvs` supplies exactly three UV pairs per source triangle, supporting an explicit reviewed correction rather than inferring a new mapping at runtime. Prius glass has unused/malformed original UVs; its saved correction projects existing glass geometry onto the generated atlas's three window regions. Hidden Prius interior geometry is omitted behind the opaque glazing. Geometry, body UVs and source normals otherwise remain intact.

The output includes a pinned GLB and preparation report. Copy both into the explicit `vehicle-research/` root, update the derivative pins in `vehicle-sources.json`, prepare a fresh static-prop bundle, then pin its report in `vehicles.json` before assembling a new stage. `static-props.ts` can bound PNG/JPEG texture dimensions with `textureMaxSize` (256–4096) while normalizing to PNG. Current atlases are 1254², below the 2048 limit. Texture objects sharing a hash are reused during OBJ conversion; route assembly deduplicates identical resources by hash. The four prototypes are shared across placements. No live reflections, transparent glass pass or application changes are required.
