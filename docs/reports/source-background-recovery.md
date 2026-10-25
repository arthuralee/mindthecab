# Source background recovery

The representative NYC audit used `bulk-route-08e23b193acff69f-train-r46-2014-8-car` at Stillwell Avenue. Its source R46 cab was present and intact. The elevated daytime scene had a black sky because the shared route adapter selected the final `.Back` state for the entire service.

The source declares sky indices 0 and 2 (`8thAve/Back_Mt.bmp`) and tunnel index 1 (`LefShut1/Black.bmp`). The representative full route selects sky at 900 m, black at 8875 m, sky at 12825 m and black at 14525 m. The daytime bitmap is absent from the downloaded source; the original curated NYC package already contains a pinned, explicitly disclosed OpenBVE Uchibo compatibility background.

The adapter now retains background changes at native 25 m block chainages. Standard playable services carry optional typed `backgroundEvents`; the renderer selects the saved image for the current route distance, including after resets. Legacy packages retain their static `backgroundAssetId`. This preserves authored black and night images rather than applying a global daylight override.

`node --import tsx tools/content/repair-backgrounds.ts <private-staged-public-root>` repairs saved original bulk variants from their saved source IR without reimporting geometry or generating images. It must run against a copied private canonical tree before verification and activation. It preserves manifest pins, adds variant import evidence, and binds the known missing NYC `8thAve/Back_Mt.bmp` reference to the already saved compatibility image. Original source hashes remain unchanged. That substitution is a best-effort recovery, not a verified original NYC sky. Repackaging historical saved normalized routes requires applying this repair again; fresh route conversions retain the background events directly.

The compatibility source SHA256 is `91433531814ac31d27b35343de9c30edfec0a7b718b2934713dc1213c0261ae7`. The helper verifies the existing saved package pin before reuse. Explicit source black transitions remain bound to their own bitmap.

Audit evidence: `reference-content/visual-audit/nyc-full-r46-before.png`. Validation: focused parser, background selection, CSV route and bulk route tests; canonical staging integrity and representative in-game review are separate checks coordinated for the final repair tree.
