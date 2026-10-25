# M4 content library and compatibility

The browser library contains four explicitly built route/train combinations: Island Line × A246/A279 and Tsuen Wan Line × A246/A279. Select by `?service=<launch id>`. `/content/library/catalog.json` lists the launch manifest URLs and disabled source inventory. Unknown service IDs, disabled content, external URLs and missing files fail with actionable errors. A route/train pairing is launchable only when listed; this is not a general OpenBVE compatibility claim.

## Supported slices and trains

| Route | Source stops (metres) | Geometry bounds | Train choices |
| --- | --- | --- | --- |
| Island Line | Sheung Wan 445, Central 1420, Admiralty 2270 | 0–2350 | A246 source cab; A279 generic cab |
| Tsuen Wan Line | Yau Ma Tei 10, Mong Kok 985, Prince Edward 1560 | 0–1650 | A246 source cab; A279 generic cab |

Island source is `Routes/Island Line - Sheung Wan to Quarry Bay/Railway/Route/HK_MTR/Island Line_up.rw`. Tsuen Wan source is `Routes/Tsuen Wan Line - Tsuen Wan bound/Railway/route/twl(ymt-tsw).rw`. The Tsuen slice imports 66 construction blocks and 283 placements, including actual source curves/grades/structures and resolved B3D/BMP dependencies. Its required route commands have no importer errors. Further stops are not represented as playable service stops.

A246 remains the existing explicit source-default substitution. A279 is `Trains/Kwun Tong Line A279-A262/train.dat`: bare `OPENBVE` header, 236,000kg, six motor plus two trailer cars, 22.5m car length, four power and three brake notches, 0.7s power and 0.2s brake delays, 2.05km/h/s service deceleration and source acceleration/motor tables. Train identities, source paths, motor samples and sound names are selected separately from route identity. Required motor samples are checked during packaging; actual filenames preserve case. DLLs and other native binaries are never copied.

A279's active animated panel and native ATS plugins are unsupported. Its launch explicitly uses the generic browser cab and authored training safety, with an authored 2.4m eye height and level camera because this source has no cockpit coordinates. It does not use the backup Panel.cfg as if it were the active cab. A246 keeps the source 2D panel. Tsuen station declarations reference missing `mtr/tkl/Door_close.wav`: each missing in-service route cue is reported and omitted. Selected train door sounds operate independently; no missing route cue is silently substituted.

All services use the pre-existing authored 15s initial/20s later dwells and 105/215s target arrivals, plus authored 80km/h route ceiling. These are training targets, not a claim to recover every source timetable. Native plugins, preceding trains, source ATS behavior and unsupported exterior/animated cab logic are excluded. The launcher names A279's generic cab and all launch descriptions state substitutions and restrictions.

## Compatibility evidence

The pinned local OpenBVE parser is `reference-content/OpenBVE/source/Plugins/Train.OpenBve/Train/BVE/TrainDatParser.cs` (reference commit `7523cdecb9f7fed599d0c0949cb15f6999072dc7`). Its format dispatch accepts bare OPENBVE separately from versioned extensions; acceleration conversion uses km/h/s to SI and direct exponents for both BVE2 and OpenBVE, with special exponent conversion only for BVE1. Versioned extended delay fields are gated at version1534. The importer accepts only bare `OPENBVE` and existing `BVE2060000`, retains strict combined-handle/electric-command-brake validation, and rejects versioned headers and incompatible brake configurations. This is explicit subset support rather than rewriting the source header.

Other extracted HK routes remain disabled: KTL includes unsupported fog/flange declarations; TKO variants have malformed RW parentheses in the currently extracted source. Inventory reasons say not yet validated where compatibility has not been established. The newly extracted NYC F v5 source remains disabled because its CSV command semantics and dependency graph are not implemented. R46 variants remain disabled because train/panel/plugin compatibility has not been validated. No source Downloads files or saved remaster assets were modified and no generation was invoked.

## Verification

`npm run build:library` builds and verifies all four manifests using declarative `tools/library/config.ts`; `npm run verify:library` checks all content hashes, meshes, event dependencies, identity and native-binary exclusion. The original `/content/island-line` remains build ID `2b6ba42ef1adc6ecd9f1`; its existing content bytes remain unchanged.

`node --import tsx tools/library/replay.ts --save` drives all four packages with ordinary public `serviceDrivingCommands`, source train physics and immediate fixed steps, with a 40,000tick ceiling. It never forces train state or completion. All three stops complete on each selection:

| Launch | Completion seconds | Final position (m) |
| --- | ---: | ---: |
| island-line-a246 | 235 | 2271.94194077 |
| island-line-a279 | 306.56666667 | 2271.73821424 |
| tsuen-wan-a246 | 235 | 1561.98232753 |
| tsuen-wan-a279 | 272.95 | 1561.97976134 |

The A279 timings differ because its imported train dynamics differ; catalog estimates are 307s and 273s rather than forcing the 235s target. Full results are saved in `docs/reports/m4-library-replay.json`. Importer tests cover actual stop bounds, physical parameters, unsupported brake rejection, selection refusal, four asset namespaces and full command-driven completion with distinct timing. Tests that require private source or generated assets explicitly skip when those inputs are absent.

## Browser audio compatibility repair

Actual Chrome decode testing found `Trains/Kwun Tong Line A279-A262/Motor2.wav` is an empty 58-byte PCM WAV: mono, unsigned8-bit, 22050Hz, `fmt`18 with a malformed declared extension length, `fact`4 and `data`0. The browser rejects zero-frame audio, which prevented A279 service startup. The deterministic offline importer now replaces only empty supported integer-PCM WAVs with a canonical one-frame silent WAV at the original channel count, sample rate and bit depth. It does not generate sound, resample or change gain. At this source format the runtime sample is 1/22050s (45.35µs), unsigned8-bit midpoint128, with RIFF padding.

Original source SHA256 remains `c8bd248ec662e5f1c90c54c29b4217ab2c398642f7c5f43cbd9a917881063832`. Runtime SHA256 is `549cefce2b4c4e24bcbd243d81fb0e283431e80e93983e41c7734335fc048d76`, 46bytes. Imported asset conversion provenance records sourceFrames0/runtimeFrames1, channel1, sampleRateHz22050, bitsPerSample8 and peak0. The manifest hashes the runtime bytes while source provenance hashes the original. No source file is modified. No external conversion runtime or FFmpeg is required.

The synthetic regression fixture reproduces the empty legacy RIFF chunk structure and checks canonical header sizes, unsigned silence, data padding, source immutability and idempotence. Package verification validates converted WAV structure and silence; all four package verification and full physics replays pass unchanged after the repair. The accepted Island/A246 baseline remains build ID `2b6ba42ef1adc6ecd9f1`. Chrome decode and end-to-end audio startup are verified separately by the runtime integration check.
