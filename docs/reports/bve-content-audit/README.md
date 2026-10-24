# BVE library and first import selection

24 October 2026. The requested download inventory, extraction, organization and candidate selection are complete. Importer/game implementation has not started in this task.

## Organized library

Open [the library catalog](/Users/arthur/Downloads/bve/Organized/README.md). The original archives remain byte-unchanged in `/Users/arthur/Downloads/bve/Routes` (6), `Trains` (3) and `Addons` (2); extracted packages are in `Organized/Routes`, `Organized/Trains` and `Organized/Addons`. Route objects and sounds remain with their packages so original relative paths and conflicting versions are preserved. The ignored workspace link `reference-content/library` points to that library.

All 11 source packages extracted: 6 route packages, 3 train packages containing 8 train variants, and 2 add-ons. There are 5,250 extracted files totaling 999,919,412 bytes, plus the generated catalog. Ten nested archives were expanded; seven non-archive helper EXEs remain untouched. No downloaded program was executed. Original SHA-256 hashes, extraction counts/bytes and filename collision checks passed. Chinese legacy ZIP names were decoded as CP950 and the original name bytes retained in the catalog. After organizing the originals, all 11 source SHA-256 hashes were reverified before and after the move. `Organized/catalog.json` records each current `sourceRelativePath`; no original archives remain at the download root.

See [extraction evidence](extraction.md), [route audit](route-audit.md), and [train audit](train-audit.md). The coordinator reviewed the extraction implementation, requested case-insensitive collision and expected-count checks, and independently reran the four extraction safety tests successfully.

## Selected first service

**Island Line: Sheung Wan → Central → Admiralty, with the supplied A246 train.** Stop positions are 445 m, 1,420 m and 2,270 m: two station-to-station legs totaling 1,825 m. Island route payload is about 20.8 MB and A246 is 8.8 MB extracted, a manageable first conversion target.

The route's actual data ends just after Quarry Bay despite its Chai Wan header. The selected section lies within the supplied data. Its declared default train, `mtr_p1_rn`, is absent; A246 is an explicit substitution, chosen because its own description identifies the Island Line and it has a small legacy 2D cab, PCM audio and no custom native plugin. Its built-in train systems still need interpretation and comparison.

The static route audit found 109 of 111 distinct direct asset references locally, and all 538 inspected texture load uses resolve. Two sound references need diagnosis: an external turnback announcement before the selected departure, and a likely filename typo later on the route. The source has a malformed Central station argument list and decorative signal/beacon objects without explicit operational signal/section commands. M2 must reproduce observed reference behavior and clearly distinguish any added restrictive-signal test scenario. Original files have not been patched to conceal these issues.

## Next implementation work

Pin the chosen source hashes, inspect the relevant OpenBVE legacy parser behavior, establish a reference execution/capture method, and define normalization/override rules for the source quirks. Then build the required RW/B3D/legacy-train import subset and this short playable service according to [Milestone 2](../../milestones/02-imported-service.md). This audit is static evidence, not a successful OpenBVE or browser playback claim.

Keep this content as a local compatibility reference for now. The Island package includes not-for-sale language, and train packages include all-rights-reserved notices; the available files do not establish permission for a monetized public release. Preserve those notices and resolve content permissions before distribution or commercial remastering.
