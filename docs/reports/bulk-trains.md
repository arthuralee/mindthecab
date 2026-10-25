# Deterministic bulk train conversion

The standalone converter is `tools/bulk/trains.ts`; run `node --import tsx tools/bulk/trains.ts` from the repository root. It reads the download library through `reference-content/library` and writes only `public/content/bulk/trains`. The bulk runner invokes the same exported API. No generation, remastering, native plugin execution, or changes to current demo configurations are involved.

Discovery finds ten downloaded train folders and four embedded R46 `Car Lengths` Train.dat configurations. Embedded configurations retain their parent asset root and are explicitly marked `configuration-variant`; they are not counted as four additional complete train downloads.

The output uses the existing runtime Train.dat, sound.cfg, Panel.cfg, Panel2.cfg and extensions adapters. Source acceleration, pressure, delay, notch, mass, and motor table values retain the existing SI conversion. IDs and ordering are stable. Missing physical parameters retain the shared parser defaults, and its 120 km/h simulation boundary is explicitly identified as authored. R46 configurations retain 12/24 declared physics units and 492,000/984,000 kg mass, while recording their distinct 4/8 physical cars. A malformed extensions entry does not substitute another train's physics.

All WAV, MP3, FLAC, BMP, and PNG files are processed recursively. WAV normalization uses the existing browser adapter; MP3/FLAC are preserved. Static CSV/B3D geometry is converted to glTF where its textures resolve. Supported Panel2 primitives bind converted source images. Legacy Panel.cfg elements and source images are preserved; typed cab conversion remains partial and existing service-specific cab presentation remains separate. Animated geometry, native plugins, unsupported BMP encodings, and unsupported cab functions remain diagnostics. A standalone static mesh inventory does not claim to reconstruct the animated exterior assembly.

Every item hashes all files in its parent source package, including unsupported files. Per-item manifests contain source SHA-256 hashes, emitted file SHA-256 hashes and byte sizes, normalized asset IDs and dependencies, plus diagnostics. No timestamps enter the output. A package failure is caught per item and does not prevent later folders or configurations from being processed. The global bulk verifier independently checks output hashes and source immutability.

Validation: two focused Vitest tests pass, covering SI mass/units, 4/8 physical formation distinction, configuration classification, native-file hashing without execution, repeat output determinism, and continued processing after a malformed train. TypeScript typecheck passes. Final actual batch counts are recorded below after the full orchestration pass.

## Actual conversion results

The full downloaded train batch completed: **14 partial packages, 0 failed** (10 top-level folders and 4 embedded configurations). The A246-only wording refresh was then completed without rerunning other trains. These counts describe source conversion packages, not 14 fully playable or visually complete trains.

| Source folder / configuration | Packages | Assets per package | Physical cars / physics units |
|---|---:|---:|---|
| Island Line A246 | 1 | 37 | 8 / 8 |
| Kwun Tong A279-A262 | 1 | 237 | 8 / 8 |
| R46 4 Car folder + its 4/8 Car Set configurations | 3 | 498 | 4 / 12; 4 / 12; 8 / 24 |
| R46 8 Car folder + its 4/8 Car Set configurations | 3 | 498 | 8 / 24; 4 / 12; 8 / 24 |
| Tseung Kwan O A301-302 | 1 | 431 | 8 / 8 |
| Tseung Kwan O A307-308 | 1 | 587 | 8 / 8 |
| Tseung Kwan O A315-316 | 1 | 428 | 8 / 8 |
| Tseung Kwan O A319-320 | 1 | 587 | 8 / 8 |
| Tseung Kwan O A325-326 | 1 | 587 | 8 / 8 |
| Tung Chung K-Train | 1 | 438 | 8 / 8 |

Across package manifests there are 587 audio assets, 4,200 texture assets, and 1,533 static mesh assets. These totals intentionally repeat shared parent assets across configuration packages. Manifests list 5,368 emitted content files totalling 886,633,566 bytes, excluding manifests and the global index. Content hashing deduplicates identical output bytes within each package.

The six R46 packages successfully convert the supported Panel2 subset. Two static exterior objects per package remain partial: `Body.b3d` references missing `texture13.bmp`, and `glow_white.b3d` requests unsupported nighttime texture behavior. Animated assemblies and native ATS functions remain unavailable. A279 has unsupported `train.bmp` encoding and invalid car7 extension geometry. The K-Train packages report a truncated `KTLK-DOORAREA.wav`, invalid coupler3 limits, missing legacy default sound samples, and unsupported or malformed exterior objects. None of these issues triggers a fabricated asset or another train's physics. Per-item diagnostics contain the complete source-specific list.

The transparency regression fixture verifies that a blue color key produces alpha 0 while the unkeyed source remains opaque, and that glTF uses `MASK`. Partial alpha textures use `BLEND`. Final global source/output audit details are owned by the bulk orchestration report in `reference-content/bulk-conversion`.
