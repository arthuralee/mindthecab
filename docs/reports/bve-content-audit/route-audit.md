# Route candidate audit

Recommend **Island Line: Sheung Wan → Central → Admiralty, with MTR A246 as an explicitly selected replacement train**, for the first M2 compatibility prototype. Source station stop chainages are445m,1420m,2270m: two legs,975m+850m,1825m driven distance. This is a bounded private engineering selection, not evidence of an already playable imported service or commercial asset clearance. No importer/gameplay changes or native executable launches were made during this audit.

## Location and method

The final library is `/Users/arthur/Downloads/bve`, available through the ignored workspace symlink `reference-content/library`. Paths below and in `route-reference-audit.json` are relative to the clean `bve` root. The extractor safely expanded archives/self-extracting containers as data; route audit read the extracted text/assets only. Original archives are retained in the separate sibling backup; the working library contains extracted content only. The static read-only helper is `tools/audit-bve-routes.py`; repeat with `python3 tools/audit-bve-routes.py reference-content/library`. Initial inspection used extraction staging; after the clean-library migration the audit was rerun against the final symlink. JSON paths are relative to the clean `bve` root. Source-package-to-directory mapping is retained in `manifest.json`; original inputs and the prior organized tree are in `/Users/arthur/Downloads/bve-original-backup-2026-10-24`.

Addon packages reside under `Addons/Kwun Tong Line - Lightning overlay` and `Addons/Kwun Tong Line - Night overlay`.

The helper decodes UTF-8 where valid, otherwise CP950/Big5, normalizes Windows slashes and case-insensitive filenames, retains relative `../texture` semantics, balances parentheses in commands and filenames such as `isl(shw-tak)`, and records source lines, distance inheritance, stations/stops, commands, declared object/background/marker/sound references, and B3D/CSV texture closure. It does not execute source files, parse meshes into geometry, prove BVE semantics, or merge different packages to hide missing dependencies. Definition counts include unused declarations. Texture counts below are load uses, including repeated loads; JSON deduplicates object/reference pairs and records uses.

## Recommended route evidence

Entrypoint: `Routes/Island Line - Sheung Wan to Quarry Bay/Railway/Route/HK_MTR/Island Line_up.rw`.

The title says “Sheung Wan -> Chai Wan”, but the actual file contains Sheung Wan turn-back siding, Sheung Wan, Central, Admiralty, Wan Chai, Causeway Bay, Tin Hau, “Fortrnees Hill” (source spelling), North Point and Quarry Bay. Last source command is7900m, just beyond Quarry Bay's7895m stop. **Chai Wan is not present.** Do not advertise this package as the complete modern Island Line.

The route declares `[Train] File=mtr_p1_rn`, not A246. A246 is selected as a compatible-era Island Line engineering replacement on the basis of the separate train audit; changing the scenario's train reference must be explicit and provenance-preserving. It is not evidence that the original route/train combination has been recovered. Train audit confirms A246 has no native plugin dependency, but built-in BVE2 safety flags and ATC-labelled panel indications still require reference decoding; no-plugin does not mean safety behavior can be omitted.

| Source station | Station declaration | Stop marker | Proposed service use |
| --- | ---: | ---: | --- |
| Sheung Wan turn-back siding |0|0|Exclude from driven service |
| Sheung Wan |225|445|Start boarding/departure |
| Central |1225|1420|Intermediate stop |
| Admiralty |2075|2270|Destination and completion |

Geometry must be evaluated from the source origin to preserve the pose and inherited settings at445m even though the service starts there. Preserve source geometry/scenery through the destination platform and a small safe overrun buffer. Do not simply discard all pre445 commands: walls, rail types, backgrounds and route transforms persist. Suppress excluded turn-back operational events explicitly in the scenario and retain their diagnostics.

Full-file static dependency result: **111 unique direct reference records,109 resolve locally;80 distinct B3D objects traversed;538 texture load uses, all resolve.** Two unresolved references:

- Turn-back station at0m, line123: `Sound/HK_MTR/twl/dpa.wav`. That exact virtual path is absent; similarly named `DPA.wav` in another KTL package does not prove interchangeable sound/provenance. It is outside the proposed driven service.
- Announcement at3525m, line228: `Sound/isl(shw-tak)/mtr_ub_noeating.wav`. This is outside the selected slice. An existing `mtr_ubl_noeating.wav` is a possible spelling repair to review as an explicit override, not an automatic source edit.

All declared Island object/background definitions and markers/sounds triggered within445–2270m resolve in the route package under this static resolver. The full route's missing sounds must still appear in an import report. No source files have been patched.

The slice includes tunnel walls, repeated platform/pedestrian/PIDS objects, decorative adjacent rails, curves (source radii down to750m within the driven slice), gradients (source Pitch9 and10, normally per-mille in this format, to confirm against reference implementation), markers and three in-scope announcement triggers. An inherited1000m curve is active at the starting stop. B3D closure uses Vertex, Face/Face2, Color, Load, Coordinates, Transparent, Cylinder, Translate and Rotate: manageable, but cylinders, transforms, double-sided faces and color-key transparency require explicit conversion tests. Assets are old BMP/B3D source material, not glTF ready for web use.

There are **no operational `@Signal`, `@Section`, `@Beacon` commands in this source scan**. Files called signal/beacon occur as FreeObj scenery; they do not establish signalling, enforcement or plugin behavior. Station declarations contain `ATS` tokens, including inconsistent `@station(Central,,,ATS,)` versus `@station(Sheung Wan,,,0,ATS,)`. Parameter meaning/legacy acceptance must be checked in OpenBVE; do not silently guess, drop safety semantics, or claim an operational safety system from these strings. Timetable arrival/departure fields are blank in the selected Island stops, so M2 needs a clearly authored test schedule, not an invented “original timetable”.

## Other route candidates

Source package names in the comparison table map to readable final directories: `Routes/Kwun Tong Line - Yau Ma Tei to Kowloon Tong`, `Routes/Tsuen Wan Line - Tsuen Wan bound`, `Routes/Tseung Kwan O Line - North Point bound`, `Routes/Tseung Kwan O Depot`, and `Routes/Tseung Kwan O South - LF2 Vision`. Each preserves its internal `Railway/Route`, `Railway/Object` and `Railway/Sound` layout/casing. The recommended train folder is `Trains/Island Line A246`.

All identified route entrypoints are legacy RW section/`@command` routes. Some `.csv` files are objects, not routes. The double `.rw.rw` extension in TKL is literal. Object formats include B3D and a few object CSVs.

| Package | Actual service / source extent | Declared train | Static missing references | Assessment |
| --- | --- | --- | --- | --- |
| ktl-upV2.0 | Yau Ma Tei→Mong Kok→Prince Edward→Shek Kip Mei→Kowloon Tong; last command5225m, last stop4388m |k_stock|1/91 direct;2/902 texture uses|Strong runner-up; first stop17m→1070m→2070m is2053m. Header “Choi Hung” is stale. Missing KTL-LOF.wav occurs4500m after destination; missing ohl_001.bmp appears in track_003/track_202 objects. No matching k_stock train identity proven. |
| twl_up_2 | Yau Ma Tei→Tsuen Wan,12stations; stops10–11010m |mtr_p1_rn|1/102 direct;0/694 texture uses|Few reference failures, but shared missing Door_close.wav affects stations; first3stops10,985,1560m offer1550m. Train still a replacement; no selected route/asset rationale stronger than Island for A246. |
| tkl_dn | Po Lam→Hang Hau→Tseung Kwan O→Tiu Keng Leng→Yau Tong→Quarry Bay→North Point→turnback; last10530m |k_stock / mtr_p1_rn variants|6/126 direct per variant;0/497 texture uses|Three similar route files with different train/timetable fields; mixed HK_MTR/tkl and HK_MTR/tkl(down) refs and source spellings. More reconciliation than Island. |
| tko-depotV2.0 | Depot→Tseung Kwan O→Tiu Keng Leng→Yau Tong→Quarry Bay→North Point→turnback; stopping and non-stop variants;10530m |mtr_p1_rn|6/144 direct stopping or7/139 non-stop;1/499 texture uses|Depot geometry/Turn and service variants add scope. Missing PIDS objects/texture, marker and sound refs; not easiest representative passenger slice. |
| tks_lf2_vision | North Point turnback→North Point→Quarry Bay→Yau Tong→Tiu Keng Leng→Tseung Kwan O→Pak Sing Kok→Tseung Kwan O South;11255m |k_stock|2/144 direct;0/568 texture uses|Explicit special test/vision route with fictional/proposed extension labels, not strongest historical reference. Missing yatpa-space.wav and psk marker. |
| KTL-lightning | Quarry Bay turnback→Quarry Bay→Lam Tin→Kwun Tong;4950m |k_stock|85/85 paths unresolved in its own nominal layout|Addon supplies a few backgrounds/weather sounds and references HK_MTR/ktl base assets. Its loose object/sound folders require installation mapping; even mapping them would leave the base route absent. Not standalone. |
| ktl_night | Same Quarry Bay→Kwun Tong sequence;4950m despite stale TKL header |k_stock|80/80 paths unresolved in its own nominal layout|Tiny route/background addon dependent on missing HK_MTR/ktl base. Not standalone. |

KTL-up's first-leg feature vocabulary is compact (curve/pitch/rail/wall/freeobj/marker/fog/announcement) but has frequent Fog edits and decorative parallel rails. TKL/depot/south packages introduce more mixed object folders, terminal/turnback behavior and malformed/cross-package references. Exact paths, source lines, missing entries, command counts and stations are in the JSON rather than inferred from archive names.

## M2 preparation and unresolved comparison

Proposed first import contract: original Island source coordinates plus explicit scenario start445m, stop1420m, destination2270m, A246 train override, small authored schedule and explicit diagnostics for excluded source events/missing out-of-scope sounds. Implement only commands required by this slice and dependency closure, with tests for Big5/case-insensitive Windows paths, nested parentheses, inherited track state, stopping markers, B3D transforms/transparency and audio placement. Do not convert decorative parallel rails into operational switches or FreeObj beacons into safety beacons.

**OpenBVE comparison has not been run.** Before claiming the M2 comparison gate, launch these exact files in an authorized reference OpenBVE environment with the deliberately selected train override, capture cab view/marker positions and curves at Sheung Wan/Central/Admiralty, record train controls/door/safety behavior, and compare position, stop distances and imported object alignment against that reference. Resolve malformed station fields using reference behavior or a documented override; if reference execution is unavailable, preserve the comparison gap and obtain captures or an authorized reference environment. Static closure is not proof of a correct imported route.

Island Agreement.txt applies to route, objects and sounds. It describes not-for-sale/no transfer for value, modification/contact conditions with ambiguous wording, and inclusion of the original agreement in public modified versions. Treat this as a private compatibility candidate; rights for commercial redistribution/remastering are unresolved. Engine licensing does not clear third-party content. Preserve original agreement/credits; do not silently relabel assets as unrestricted open source. This audit does not authorize contacting authors, publishing assets, or starting M2 implementation.

Validation performed: `python3 tools/audit-bve-routes.py` against the verified final library, then independent assertions for Island train declaration, first3station chainages, zero missing texture closure, and exactly2unresolved direct paths. Read-only archive/text inspection only; no executables or plugins were run, no gameplay files changed, no commit made.

Clean-library follow-up validation: semantic route discovery excludes embedded Object examples and recognizes addon route files regardless of renamed package directories. Final rerun found the same11route entrypoints, including both addons; selected Island closure remains111direct references/2missing and538texture load uses/0missing. No route findings changed and no source content was edited.
