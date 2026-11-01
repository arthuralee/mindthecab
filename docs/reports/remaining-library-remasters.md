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

Source-media restoration is locally installed. Route-material and photographic-cab candidates are being verified separately. Integrity, actual playback, driving, visual acceptance and listening acceptance remain distinct evidence.
