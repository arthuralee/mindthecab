# BVE download extraction audit

24 October 2026. Eleven original packages initially downloaded directly into `/Users/arthur/Downloads/bve` were inventoried and extracted without running any downloaded EXE, DLL, script or installer. Original source SHA-256 hashes were checked again after extraction; all eleven remain unchanged.

The coordinator moved the verified library to `/Users/arthur/Downloads/bve/Organized`. Its `README.md` provides a human package catalog and relative internal entrypoints; `catalog.json` provides the full machine-readable evidence. The ignored workspace link `reference-content/library` points to the final library. Downloaded assets are not repository content.

## Result

All 11 top-level archives extracted successfully. Library contents: **5,250 extracted files, 999,919,412 bytes**, excluding generated README/catalog. Categories: 6 Routes, 3 Trains and 2 Addons. Package boundaries and original Route/Object/Sound relationships were retained; no conflicting packages were merged or flattened.

| Input | Category | Extracted files | Bytes including retained nested archives |
| --- | --- | ---: | ---: |
| BVE_Isl_2.0.exe | Routes | 339 | 20,805,754 |
| K Train Gift Pack.rar | Trains | 2,933 | 863,942,350 |
| KTL-lightning.zip | Addons | 8 | 589,450 |
| ktl-upV2.0.zip | Routes | 328 | 5,127,465 |
| ktl_night.zip | Addons | 3 | 42,173 |
| mtr_A246.exe | Trains | 41 | 8,810,446 |
| mtr_p2c_3d_KTL(A279-262).rar | Trains | 308 | 59,820,563 |
| tkl_dn.zip | Routes | 235 | 6,162,438 |
| tko-depotV2.0.zip | Routes | 421 | 8,366,354 |
| tks_lf2_vision.zip | Routes | 402 | 8,992,338 |
| twl_up_2.zip | Routes | 232 | 17,260,081 |

Ten recognized nested archives were expanded alongside their originals as `.expanded` directories, including wrapped `Railway.exe` files and six identical train destinations RARs. Seven helper EXEs were not recognized as archives: Island `StrView.exe` and six `converter2.0r.exe` copies. Those files remain untouched, with failed archive-probe diagnostics in the catalog. There are no unexpanded recognized archives or top-level extraction failures. The catalog records 765 groups of duplicate file SHA-256 hashes; duplicates are preserved in their package contexts.

KTL-lightning and ktl_night are overlays requiring the base `Object/HK_MTR/ktl` dependency; their separate Addons classification avoids presenting them as self-contained routes. Embedded RW files under Object directories are excluded from primary route entrypoints.

## Verification and reusable tool

`python3 tools/extract-bve-library.py ~/Downloads/bve reference-content/library-staging/Organized-verified` completed with all 11 inputs extracted. This is the historical extraction command, run when inputs were flat in the download root; the extractor inventories one input directory without descending into category folders. The originals now reside in `~/Downloads/bve/Routes` (6), `Trains` (3) and `Addons` (2), with current relative paths recorded in the catalog. All eleven original hashes were verified again before and after this organization; names and bytes are unchanged. The script refuses nonempty output destinations. ZIP extraction uses Python's standard library; RAR and self-extracting archive containers use `/usr/bin/bsdtar` (libarchive), never executable launch.

For every top-level and recognized nested archive, preflight validates absolute paths, parent traversal, drive prefixes, links/special entries, and case-insensitive/NFC-normalized duplicate file paths. No collisions were found. Expected regular-file counts and uncompressed byte sizes from archive entries are independently compared to the resulting files and bytes; all matched. Post-extraction trees contain regular files/directories only, without symlinks. Extraction has 100,000-file, 5 GiB per-archive/tree and nested-depth limits. Source package hashes, expected/actual counts, nested statuses and errors are retained in `catalog.json`.

The non-UTF8 filename in `ktl_night.zip` was decoded as strict CP950 to `觀塘線下行(黑夜版).rw`; its original filename bytes are recorded as hex in the catalog. Other decoded paths needed no replacement-character fallback.

`python3 tools/test-extract-bve-library.py`: **4 tests passed**. Tests independently exercise parent/absolute/drive traversal rejection, symlink rejection, case-collision rejection, ordinary archive extraction/count verification and source-hash preservation. Original package extraction also validates the bsdtar branch on the actual RAR/SFX inputs.

No permission to redistribute the extracted assets is inferred. Existing readmes, agreements, licenses, nested source archives and helper binaries are retained for the separate route/train compatibility and provenance audit.


## Extracted-only organization requested after initial extraction

The current user-facing library is `/Users/arthur/Downloads/bve`, with six `Routes` folders, eight individual `Trains` folders and two `Addons` folders. There is no Organized wrapper and no EXE, ZIP, RAR or 7Z file recursively. The complete previous library, including all original archives, is preserved at `/Users/arthur/Downloads/bve-original-backup-2026-10-24`; the original detailed extraction catalog remains there at `Organized/catalog.json`. The earlier paths and commands above are historical evidence.

The migration normalized outer package wrappers and named route/train folders readably while preserving operational inner paths. Gift-pack trains are now six separate train folders. Recognized nested archive contents remain in readable `- extracted` subfolders, while the containers and non-archive helper programs are outside the clean library in the backup. All package agreements, readmes and license notices remain with their content.

Before/after accounting: 5,265 previous regular files; 5,233 copied content files totaling 982,195,011 bytes; 32 excluded files comprising 11 original archives, 10 nested archive containers, 7 helper EXEs, 3 replaced generated catalog/README files and 1 Finder metadata file. The final clean tree has 5,235 content/catalog files including its new README and manifest. Finder may add `.DS_Store` metadata as the folders are browsed; these files are counted separately and do not change content accounting. Finder's changing `.DS_Store` snapshot was recorded after the backup move; all downloaded content hashes remained unchanged.

`python3 /private/tmp/mtrsim-verify-clean-library.py` passed after migration: every backup file accounted for, every copied content SHA-256 matching, no case-insensitive duplicate destination names, six routes/eight trains/two addons, and no symlinks or archive/executable suffixes inside the clean library. The verifier tolerates only newly generated `.DS_Store` metadata beyond the exact expected clean-library file set, and counts package directories without counting Finder files. The generated `manifest.json` provides a durable old-to-new path and hash mapping; the `/private/tmp` checker is a one-off independent verification aid. The ignored `reference-content/library` symlink now points to the clean library root.
