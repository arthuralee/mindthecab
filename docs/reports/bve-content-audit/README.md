# BVE library and first import selection

24 October 2026. The requested download inventory, extraction, organization and candidate selection are complete. Importer/game implementation has not started in this task.

## Organized library

Open [the extracted library](/Users/arthur/Downloads/bve/README.md). It now contains **6 readable route folders, 8 individual train folders and 2 addon folders**, directly under `Routes`, `Trains` and `Addons`, with no Organized wrapper and no EXE/ZIP/RAR/7Z files anywhere in the clean tree. Route objects and sounds retain their original relationships beneath each Railway root. The ignored workspace link `reference-content/library` points to `/Users/arthur/Downloads/bve`.

All original archives and the complete previous extracted library remain untouched in `/Users/arthur/Downloads/bve-original-backup-2026-10-24`. The clean library contains 5,233 content files totaling 982,195,011 bytes, plus its generated README and manifest. Every copied content hash matches its source; all 5,265 previous regular files are accounted for as copied or excluded. `manifest.json` maps previous paths to current paths and explains exclusions. The old detailed archive catalog remains in the backup at `Organized/catalog.json`.

The selected route is `Routes/Island Line - Sheung Wan to Quarry Bay/Railway/Route/HK_MTR/Island Line_up.rw`; the selected train is `Trains/Island Line A246/Train.dat`. No downloaded program was executed.

See [extraction evidence](extraction.md), [route audit](route-audit.md), and [train audit](train-audit.md). The coordinator reviewed the extraction implementation, requested case-insensitive collision and expected-count checks, and independently reran the four extraction safety tests successfully.

## Selected first service

**Island Line: Sheung Wan → Central → Admiralty, with the supplied A246 train.** Stop positions are 445 m, 1,420 m and 2,270 m: two station-to-station legs totaling 1,825 m. Island route payload is about 20.8 MB and A246 is 8.8 MB extracted, a manageable first conversion target.

The route's actual data ends just after Quarry Bay despite its Chai Wan header. The selected section lies within the supplied data. Its declared default train, `mtr_p1_rn`, is absent; A246 is an explicit substitution, chosen because its own description identifies the Island Line and it has a small legacy 2D cab, PCM audio and no custom native plugin. Its built-in train systems still need interpretation and comparison.

The static route audit found 109 of 111 distinct direct asset references locally, and all 538 inspected texture load uses resolve. Two sound references need diagnosis: an external turnback announcement before the selected departure, and a likely filename typo later on the route. The source has a malformed Central station argument list and decorative signal/beacon objects without explicit operational signal/section commands. M2 must reproduce observed reference behavior and clearly distinguish any added restrictive-signal test scenario. Original files have not been patched to conceal these issues.

## Next implementation work

Pin the chosen source hashes, inspect the relevant OpenBVE legacy parser behavior, establish a reference execution/capture method, and define normalization/override rules for the source quirks. Then build the required RW/B3D/legacy-train import subset and this short playable service according to [Milestone 2](../../milestones/02-imported-service.md). This audit is static evidence, not a successful OpenBVE or browser playback claim.

Keep this content as a local compatibility reference for now. The Island package includes not-for-sale language, and train packages include all-rights-reserved notices; the available files do not establish permission for a monetized public release. Preserve those notices and resolve content permissions before distribution or commercial remastering.
