# Remaining library remasters

1 November 2026. Arthur requested the remastering process for every remaining route and train. Work stays within saved content and offline tooling. New artwork remains pending user review; originals are retained. Production publication is separate from local registration.

## Source-media baseline

The initial playable gaps were nine route variants in Kwun Tong, full Tsuen Wan, Tseung Kwan O (six services) and Nankang, plus five Tseung Kwan O K-Train configurations and the unpaired Tung Chung K-Train. A279 already had exact remastered counterparts. Existing Island, F, Piccadilly and accepted train packages remain outside this work area.

Dependency preflight checked all nine source routes. Four reviewed package-local path mappings resolve nine stale references: the North Point-bound/depot platform-gap recording and two depot milestone spellings. Route source lines reuse the same North Point marker and gap-call context. No neighboring package is searched or borrowed. The 64×64 North Point milestone is a single-frame GIF89a mislabeled BMP; the saved PNG retains its original bilingual lettering, purple line and arrow. Raw source SHA-256 is `8a8d3f094fd5b63879ec459c9b4758601fd7c0075bea7e3c23ff134bf2a09586`; the gap recording is `532337e1a06da15eca2da9a2e918ca08b996db81afe3a5ca70cb462f96fd9201`.

Twenty route-recording paths and 47 train-recording paths have complete, native-rate/channel PCM16 decodes. These are the supplied MS/IMA ADPCM recordings, with no trimming, filtering, gain, resampling, replacement speech or changed motor tables. The decoder records actual output hashes/durations and tool versions. Compressed-source duration estimates can differ by a codec block from the actual full decode. Original sources remain immutable. Saved inputs are under `reference-content/source-media-recovery/{remaining-routes-v1,ktrains-v1,ktrains-ima-v1}/` and `reference-content/source-image-recovery/tko-north-point-v1/`; the versioned registry is `tools/bulk/source-media-recoveries.json`.

Local restoration changes only `kwun-tong`, `tseung-kwan-o`, `tseung-kwan-o-k-train` and `tung-chung-k-train`. It restores 32 missing distance announcement cues and six missing source markers, and repairs eight audio assets in each of five TKO formations plus seven in Tung Chung. The same asset IDs, source identities, sound roles, motor tables, train/panel documents, railway geometry, placements, station operations and existing cues are retained. Canonical verification checks 112 authored launches, 16 owners, 43 variants and 11,123 pinned files. The catalog/default and all other owner hashes are unchanged.

Fresh conversion consumes the pinned saved media rather than transcoding during publication. Changed source or saved bytes block conversion. Generic family aggregation also preserves saved train audio recovery. Per-variant `MEDIA-RECOVERY.json` / `AUDIO-RECOVERY.json` retain command anchors and source/output hashes; original import diagnostics remain historical evidence, with the source-restoration supplement explaining corrected omissions. Source conversion intermediates from before this repair must be re-audited/reconverted rather than treated as current.

Runtime evidence is private `reference-content/remaining-remasters-2026-11-01/media-browser-review-v2/`. All 14 unique restored announcement clips complete naturally through the ordinary session loader and TrainAudio across three source launches, with zero audio errors. Captures total 134.64 seconds; objective analysis finds zero nonfinite/full-scale samples, peaks 0.565–0.586. This is targeted playback, not whole-route trigger or listening acceptance. A representative repaired K-Train session decodes 115,525,340 audio bytes: native source recordings exceed the older M3 64 MiB sample budget. No downsampling or recording removal was silently substituted to meet that budget.

Activation and backups are under `reference-content/remaining-remasters-2026-11-01/{train-audio-stage-v2,media-stage-v4}/`. Only their four archived owners are recovery inputs; neither archive is a complete previous library. `source-repair-activation-verification.json` independently confirms the affected hashes and unchanged catalog.

Verification: focused source/packaging tests pass; the broader suite has 580 passing tests and the previously documented unrelated LT1973 assertion expecting three source pairings rather than the existing six. Application typechecking and the strict standalone tooling check pass. No `src/` changes, app/Worker deployment or production content upload occurred.

## Review status

Source-media restoration and the following route-material siblings are locally installed. Integrity, actual playback, driving, visual acceptance and listening acceptance remain distinct evidence.

## Route-material siblings

All nine remaining playable source services now have independent remastered siblings. Full source extents, stops, unchanged continuation, original railway layout, station art/signs, geometry buffers, UVs, placement poses and operating data are retained. The actual pass is selective broad-material work, not a rebuilt city or replacement of every texture. Original route owners remain available and unchanged after the media-baseline repair.

| Family | Source services | Saved candidate | Material bindings / images | Treated placements |
| --- | ---: | --- | ---: | ---: |
| Kwun Tong | 1 | `kwun-tong-material-v3` | 4 / 4 | 382 / 941 |
| Full Tsuen Wan | 1 | `tsuen-wan-material-v2` | 9 / 9 | 196 / 2,152 |
| Tseung Kwan O | 6 | `tseung-kwan-o-material-v2` | 8 / 8 | 1,676 / 16,761 |
| Nankang | 1 | `nankang-material-v1` | 5 / 2 | 592 / 2,791 |

Candidates live under `reference-content/remaster/candidates/`; exact versioned plans are indexed in `tools/remaster/route-materials.md`. Kwun Tong gains granular track bed, fine concrete and restrained ribbed metal. Tsuen Wan gains eight source-colour ceramic material sheets and a concrete treatment; exact separate names, wayfinding, black source borders and remaining station surfaces stay original. Tseung Kwan O gains track bed, platform floors, perforated ceiling sheet, metal ribs and tunnel concrete. All six variants have actual treated placements: 282/246/328/246/328/246 in source-variant order. Nankang gains selected concrete/slab surfaces while preserving the recovered bored-tunnel geometry, existing brightness cues and accepted C341 cab.

The normal source textures retain their complete alpha envelopes. Kwun Tong's reviewed image bytes were reused unchanged after the source-media rebase. The first TKO inventory was expanded after used-resource checks showed four variants did not use the initial materials. Tsuen Wan's source border mask was tightened after matching views exposed a strip of inherited coarse grain. Saved outputs remain authoritative; publication never regenerates them. Per-variant material/dependency/approval evidence is retained, with user visual acceptance pending.

The four route owners contain 55,416,619 pinned bytes in total. Their 23 unique new images occupy 17,301,504 decoded RGBA bytes across the complete four-family set (not a claim that all are resident together). Geometry/draw-call counts are unchanged by the material treatment.

Matching visible Chrome 156 inspector samples at 1440×900, cab/HUD off, compare Kwun Tong 1,070 m, Tsuen Wan 2,450 m, TKO 3,500 m and Nankang 100 m. Source/candidate samples are approximately 120 FPS with p95 9.9–10.0 ms; draw calls stay 80/182/79/154. Maximum observed intervals range up to 50 ms in the TKO candidate sample. All samples remained foreground. These are ten-second local static samples, not GPU execution, network-startup, whole-service or listening acceptance. Raw profiles and matching frames are under `profile-*-{before,after}/` in the private work directory.

Normal-player review loads every new route variant with zero reported runtime/audio/resource errors and exercises door closure, acceleration and emergency pressure response in representative A279, K-Train and C341 pairings. Full fixed-step automatic replays complete Kwun Tong, Tsuen Wan and the nonstop TKO depot service. The other six reproduce the original controller's stop-sequence failure exactly; `full-service-replays.json` records the confirmed source comparison. This does not establish complete operational acceptance for those six services.

Local route activation is archived separately in `local-route-activation-{1,2,3,4}/`; the original source owners, prior catalog rows and Island default remain exact. The final new families use the ordinary shared loader and library selection, with no runtime appearance branch, new schema, renderer or app deployment. Remaining inherited low-resolution signs/posters, static people/hardware, source scenery omissions and source-controller limitations are explicitly retained.

Standard family reaggregation of the six new owners and their required source train dependencies passes, retaining 1,698 PNG/SVG/BIN/WAV assets byte-for-byte without authoring/generation. Evidence: `scoped-reaggregation-verification.json`. A complete-library private reaggregation separately reproduces the known missing stable Island `variants/island-line-full-remastered/approval.json` failure documented in the earlier handoff. That check does not alter the live library; it is a broader existing repackaging limitation, not permission to weaken the accepted Island approval guard.
