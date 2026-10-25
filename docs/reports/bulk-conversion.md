# Downloaded BVE library: complete batch conversion

The offline batch discovers authored route definitions and train configurations in `reference-content/library` (the existing read-only link to `~/Downloads/bve`). It does not crop a route to three stops, generate imagery, remaster content, execute native plugins, change the runtime catalog, or replace the existing demonstrations.

Inventory: **17,733 files; 7 route packages; 10 train folders**. The route worklist contains **64 definitions**: 45 primary routes (36 NYC F variants and 9 Hong Kong definitions), 2 addon overlays, and 17 embedded route backups. Object CSV meshes are excluded from route discovery. The train worklist contains **14 train.dat configurations**: 10 top-level trains and 4 embedded R46 car-length variants. Backup and overlay definitions are attempted separately; their presence does not imply that their original dependency set is complete.

Run `node --import tsx tools/bulk/run.ts` from the repository root. This rebuilds only `public/content/bulk`, writes inventory, per-item compatibility results and audit manifests to `reference-content/bulk-conversion`, and independently verifies the result. The generated asset trees and machine reports remain ignored by Git. `--trains-only` preserves completed route artifacts and the original source audit while rebuilding trains, for an interrupted or revised train pass. It requires all route results from the same inventory to exist. `--routes-only` similarly refreshes routes while preserving a completed train pass.

Run `node --import tsx tools/bulk/verify.ts` to repeat the independent audit. It hashes every original source against the pre-conversion snapshot, checks every generated output against its saved hash, compares the worklist with the current library, verifies exact route/configuration coverage, checks source hashes in route and train dependency manifests, and validates mesh buffer/image references. Route JSON extents are compared with the saved source command IR. The audit can pass while individual conversions remain partial or blocked; it measures complete and reproducible accounting, not runtime playability.

Each route result reports conversion status separately from `playable: false`. Full authored chainage and stop commands are retained whenever parsing succeeds; incompatible source syntax and missing assets remain explicit diagnostics rather than being silently omitted. Trains retain source configuration variants, available cab images, sounds, static exterior meshes and dependency hashes. Native plugins and unsupported animated behavior remain blockers. No generated artifact is advertised as a launchable modern service.

The machine-readable failure ledger is `reference-content/bulk-conversion/report.json`, with per-route result files under `public/content/bulk/routes` and per-train manifests under `public/content/bulk/trains`.

## Verified batch, 2026-10-25

All **64 route definitions and 14 train configurations** were attempted. Every route has source command IR; original files remain untouched, and rejected expressions retain original source text and line diagnostics. **27 routes have normalized full-range geometry; 36 have source IR plus converted assets; 1 backup remains blocked.** All 14 trains are partial conversions. None is marked playable.

| Definition group | Attempted | Normalized geometry | IR and assets only | Blocked |
| --- | ---: | ---: | ---: | ---: |
| Primary routes | 45 | 9 | 36 | 0 |
| Addon overlays | 2 | 2 | 0 | 0 |
| Embedded backups | 17 | 16 | 0 | 1 |

The primary package extents below come directly from authored chainage; stop counts count source stop commands. Variants preserve their own stops and complete range.

| Route package | Variants | Normalized | Source end, metres | Source stop commands |
| --- | ---: | ---: | ---: | ---: |
| Island Line - Sheung Wan to Quarry Bay | 1 | 1 | 7,900 | 10 |
| Kwun Tong Line - Yau Ma Tei to Kowloon Tong | 1 | 1 | 5,225 | 5 |
| NYC Subway F Line - v5.0 RC | 36 | 0 | 45,275, 55,700, 59,228 | 27–46 |
| Tseung Kwan O Depot | 2 | 2 | 10,530 | 2–7 |
| Tseung Kwan O Line - North Point bound | 3 | 3 | 10,530 | 8 |
| Tseung Kwan O South - LF2 Vision | 1 | 1 | 11,255 | 8 |
| Tsuen Wan Line - Tsuen Wan bound | 1 | 1 | 11,010 | 12 |

For example, the SMEE F route “CI To 179 – Culver LCL – 6 Av LCL – Queens EXP – Hillside LCL” retains **46 stop commands**, its last authored stop at **45,267 m**, and source chainage through **59,228 m** in the IR. The 36 F variants stop before normalized route export because their animated signal models require explicit state semantics. Their full source and available converted assets are preserved; they are not described as fully converted routes. The sole blocked backup is `Tseung Kwan O Depot/.../TKLBeta.rw`, which has missing object dependencies and an importer normalization error.

The compatibility ledger contains repeated per-variant diagnostics; the following counts are diagnostic occurrences, not unique missing files.

| Diagnostic category | Occurrences |
| --- | ---: |
| `OBJECT_CONVERSION_FAILED` | 25,013 |
| `UNSUPPORTED_COMMAND` | 6,155 |
| `UNSUPPORTED_DECLARATION` | 2,065 |
| `MARKER_CONVERSION_FAILED` | 1,795 |
| `AUDIO_CONVERSION_FAILED` | 928 |
| `STATION_AUDIO_CONVERSION_FAILED` | 598 |
| `SOURCE_EXPRESSION_OMITTED` | 885 |
| `ROUTE_NORMALIZATION_FAILED` | 37 |

Rejected source expressions are retained verbatim with their source lines, and the adapter retries without those individual invalid expressions. Unsupported signal semantics, animation, native plugins, timetable/door defaults and missing dependency closures remain compatibility work. Post-final-stop announcements and markers are included through the full authored range.

The final independent audit **passed with zero errors**: **17,733 original source files** remained byte-for-byte unchanged, **10,663 generated files** were hash checked, every worklist item has a result, and asset dependency/reference checks passed. Output totals **1,590,297,756 bytes** (about 1.59 GB). Route assets are content-addressed and shared across variants; the route manifests describe **4,240 unique source asset bindings**.
