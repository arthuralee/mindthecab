# M3 saved content packaging candidate

The existing Sheung Wan art study was approved by Arthur for M3 implementation. This work saves that study as standard glTF assets and packages immutable browser delivery resources. The exported PBR conversion and acoustic changes remain candidates for runtime/user review; neither exporting nor the legacy `approved/` directory name grants new artistic approval.

Current candidate build: `2d25f6ea8d61d601c2b8fcd7`. Manifest SHA-256: `8ac505f0ece23d3d1c11d7383048fa34c3f57bd94fbf8539565662ba6556ca66`. Local runtime: `/?look=remastered`; original M2 and `/?look=study` remain available. Root's integrated M3 report records browser/performance and acceptance results separately.

## Saved output and provenance

Authoritative offline exports are retained under ignored `reference-content/remaster/approved/`: station, near tunnel, later tunnel and cab glTF/bin/PNG files; `ranges.json`, `provenance.json` and `approval.json`. Normal builds read these files without generating images, constructing meshes or rasterizing instrument labels. `npm run export:remaster` is an explicit authoring/export command with a development server running; `REMASTER_AUTHOR_URL` selects its origin. It records the exported candidate as `awaiting-runtime-and-user-review`.

`approval.json` contains the source-study approval statement, source code/material hashes, exact range placements and transitive source mesh/texture hashes, all four reference image hashes/dimensions, all 32 exported output hashes/sizes and PNG dimensions, actual Chrome/Node/Babylon/Playwright versions, export-code hashes, evidence paths and known limitations. It is included as a hashed metadata resource in the runtime manifest. Generation prompt and concrete provenance remain in [the original provenance report](art-study-provenance.md); concrete is 1254 × 1254, despite the original 1024-square request. Cab scales are 1024 × 1024; printed labels are 1024 × 256; procedural material maps are 256 × 256.

The recorded tools are Google Chrome 156.0.8078.47, Node v22.15.0, Babylon core/serializers 8.56.2 and Playwright 1.64.1. Reference photographs guide appearance; their original URLs, dates and precise historical identity were not supplied. They do not establish surveyed station geometry or authoritative cab lettering.

## Verification

- `npm run build:remaster` builds deterministic resource hashes and immutable version URLs; repeated builds produced the same identifier and manifest hash.
- `npm run verify:remaster` validates 194 logical resources / 189 unique files, totaling 32,466,297 bytes, every resource hash/size, all external glTF dependencies, nine exact cab node/material bindings and unchanged operational service/train JSON after reversing URL rewriting.
- Eight tests in `tests/remaster-package.test.ts` and `tests/remaster-ranges.test.ts` pass. They cover unchanged reimport, unrelated-source rebasing, renamed/missing placements, changed source meshes/transitive textures, missing dependencies, invalid/gapped/overlapping ranges, changed-resource isolation, deduplication, immutable URL pinning and atomic publish/overwrite rejection. TypeScript passes.
- Publishing first stages a complete version, verifies any existing immutable version byte for byte, then atomically replaces the manifest pointer. A running session retains its version's original service, train, panel, audio, geometry, buffers and textures.
- Browser evidence is retained in `reference-content/evidence/m3/delivery/`. Delivery independently verified zero speed, BC 300 kPa, MR 780 kPa and B3 handle alignment after glTF handedness conversion, plus live door/emergency material bindings. Root reviews the matching screenshots and integrated journey.

## Scope and conversion fixes

Three remastered chunks cover 390–534, 534–702 and 702–870 m; the platform ends at 520 m. Boundaries follow the accepted 24 m batches. Ten original placement chunks support the rest of the route and lazy original comparison. Shared byte-identical exported dependencies use one file; runtime GPU ownership/accounting is delivery's responsibility.

The offline material recipe corrects StandardMaterial-to-PBR conversion: enamel roughness .80/specular .18; dial/printed material roughness 1/specular 0; source dial emissive values .08/.085/.066 are converted from sRGB to linear. Original base colors, rasterized marks, geometry and glass opacity .035 are retained. Root requested these contrast-preservation fixes after observing a broad specular highlight and washed scale faces. The final material candidate still requires actual review.

Platform screen doors remain static. The accepted geometry batches glass and bars by material/24 m section, without separately named moving leaves. Animated PSDs require decomposing geometry into correctly aligned paired leaves and reviewing their motion. Cab door indication and railway door logic remain live. This is an explicit M3 presentation limitation, not a completed animated-door check. No full-route artistic expansion or new audio recordings are claimed.
