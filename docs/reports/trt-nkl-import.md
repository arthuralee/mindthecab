# Taipei Nankang Line import — 26 October 2026

The downloaded `~/Downloads/TRT-NKL.exe` contains one original Taipei Rapid Transit Nankang Line service, **昆陽 → 西門 (Kunyang → Ximen)**, and its **TRT C341** train. Extraction and the initial offline conversion audit pass. Publication is pending a user decision on newly encountered importer behavior; no Taipei launch or owner has been activated, and the existing library remains unchanged.

## Source and extraction

- Original archive: 11,012,523 bytes, SHA-256 `57737e67f3d338043e84830f8ecc9a9120972ab37c00667d1ba619aabb35f703`.
- Embedded RAR begins at byte 50,176; payload SHA-256 `5784934074d175e018e91a00773230d7ab8be3b6cc0f8525711dc3173cad2afc`.
- The executable was read as data and never run. Both installed bsdtar versions reject its solid RAR compression. Extraction used the existing OpenBVE-bundled SharpCompress assembly through a private, locally compiled C# helper and sequential solid extraction.
- All 548 files / 36,728,854 bytes match the archive's entry sizes and totals. The helper preflights paths, duplicate names, encryption and unpacked-size bounds. Source files remain byte-identical when organized into the batch library; archive-to-library paths and per-file SHA-256 hashes are saved in `reference-content/trt-nkl-import/archives.json`.
- The batch retains `extracted/`, `library/`, `converted/`, `reports/` and `evidence/`. Original asset binaries, generated assets and private evidence are intentionally uncommitted.

The original `Railway` tree maps to `library/Routes/TRT-NKL/`; `Train/TRT C341` maps to `library/Trains/TRT C341/`. Chinese pathnames are retained. Only the actual `train.dat` is a configuration; the source backup `複製 (5) -train.dat` and `train.txt` remain preserved files.

## Verified initial conversion

Stable identities are `route-1125d40684657d16` and `train-trt-c341`. The route source is `Routes/TRT-NKL/Route/台北捷運(Taipei Rapid Transit)/南港線(Nankang Line)/C341-台北捷運南港線-下行.csv`, SHA-256 `f9335faa50c3f41ed9c80a0e72aa21c3cf422d84080d50d9b8d3b1548d5151aa`.

The route has 422 normalized 25 m blocks over its full declared 0–10,550 m extent. All 11 passenger stops match the independently inspected source order and positions; the final Ximen stop is at 10,250 m. Initial conversion retains 2,340 scenery placements and eleven source announcement declarations. Timetable validation passes, including the explicitly reported deterministic dwell-based departure estimate at the final stop. The route declares no operational signal commands; decorative signal meshes do not establish native ATC support.

`reports/verification.json` passes unchanged-source, output-hash, complete-extent and dependency checks for 548 source files, 582 generated files, one route result and one train result. A passing audit means every input has a correctly inventoried result; the train result is currently a conversion failure, not a playable train. `reports/route-semantics.json` separately confirms all station calls, finite contiguous geometry and the complete route extent.

Existing authorized recovery categories cover five malformed decorative meshes, two malformed faces, undeclared ground and three missing station recordings (`wxpHSP.wav`, `wxpzx.wav`, `wxpxm.wav`). Their exact source diagnostics remain saved. This is original-content conversion with no remastering or generated replacement art/audio.

## Required decision before publication

The initial dry-run gate is saved in `reports/publish-report.json`. No limitation decisions have been invented or supplied.

| Feature and source evidence | Impact and can-run assessment | Shared implementation scope |
| --- | --- | --- |
| `train.dat` lines 3–6: active acceleration rows such as `3.6,0,130,22,1` | Our parser rejects the zero second acceleration value, so the required C341 train cannot load. OpenBVE reports the invalid field and applies a 1 m/s² stage-one acceleration default; it also raises the lower stage-two speed to stage one. A train substitution or accepting invalid physics is not a repair. | Small offline parser change with explicit diagnostic evidence and tests against native recovery/acceleration values. Preserve source bytes and the existing handling of valid curves. |
| 63 `Track.Pole` commands, beginning at route line 353, and five `Structure.Pole(0;type)` declarations at lines 166–172 | These supplied meshes represent third-rail scenery. Omitting them leaves visible third-rail gaps throughout the route but does not change track alignment, stations or train dynamics. The route could run meaningfully with an explicitly accepted visual limitation after the train repair. | Moderate offline syntax/placement support: two-index structure declarations, per-rail state and termination, native interval alignment, side mirroring and asset closure. Existing static mesh rendering can consume the result; no route-specific renderer is needed. |

Native evidence was inspected in the existing local OpenBVE source: `Plugins/Train.OpenBve/Train/BVE/TrainDatParser.cs` (acceleration parse and post-validation), `Plugins/Route.CsvRw/Namespaces/Track/Track.cs` (`Pole`/`PoleEnd`), and `Plugins/Route.CsvRw/Structures/Route/Pole.cs` (placement cadence and mirroring).

The user was offered full importer support, the required train repair plus an explicit third-rail omission, or deferral. Further implementation and library activation await that choice under the content workflow's unsupported-feature decision contract. Browser operation, a complete driving replay and final canonical-library verification have not yet been performed.
