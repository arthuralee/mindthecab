# Representative route visual audit

This bounded audit samples the five library route groups and representative train configurations; it does not certify every variant or full route gameplay. Repairs use saved source artwork and typed runtime bindings, with no generative artwork.

## Findings and repairs

| Route group / train | Finding | Repair |
| --- | --- | --- |
| Island Line / A246 | Source 2D panel cropped instruments at some window shapes. | Fit the complete authored panel while retaining its aspect ratio. |
| NYC Subway F / R46 8-car | Elevated daytime scenery used the final tunnel's black background throughout. R46 cab was intact. | Restore background changes by route distance in 45 saved original variants. For 36 NYC variants, reuse the existing disclosed compatibility sky for missing `8thAve/Back_Mt.bmp`; preserve explicit black/night backgrounds. |
| Tsuen Wan / A279 | Missing or incorrectly framed animated source cab. | Recover 15 source parts and correct driver origin/camera framing. |
| Kwun Tong / A279 | Same shared-train cab failure. | Apply the same source cab recovery and framing correction. |
| Tseung Kwan O / K-Train | Missing/framed cab and opaque green window pane. | Recover five source parts across all five configurations, with half-car driver origin, 60° vertical field of view and 11° panel-camera counter-pitch. Recover the identified window transparency. |

The K-Train `em1.png` is an RGB PNG with no alpha/`tRNS`; its declared `(25,25,45)` key is absent. Recovery requires the exact source path, 512 × 1024 dimensions and SHA256 `cf38f84a29d036a6b4c9dbb007c7a03a42f6c9744b7dc09a15e436ce4679d842`. It changes only alpha in the identified pane region, preserving RGB, frame/lower panel and separate right-window translucency. NYC green roof strips are authored opaque `color 0,75,0` geometry and remain unchanged.

The NYC substitute is the already saved, pinned OpenBVE Uchibo background, not a verified original NYC skyline; affected variant reports disclose it. See [background recovery](source-background-recovery.md) and [cab recovery](source-cab-recovery.md) for provenance and exact scope. Animated cabs use supported typed motions only. A279 needles are live; K-Train pressure artwork is authored static. Existing native ATS/damping limitations remain disclosed.

## Game frame and evidence

Per user feedback, commit `01159f7` bounds the shared world/cab/HUD frame to 4:3–16:9 with black bars. Small views scale one compact logical plane; the library remains responsive. Root browser review confirmed a 627 × 713 window gives a centered 627 × 470 frame with approximately 121 px bars and compact controls. Final K-Train review shows the forward rail/signal through the recovered pane, retained window tint and complete speed/pressure artwork.

Private before/after screenshots are under `reference-content/visual-audit/`: Island A246, NYC R46, Tsuen Wan/Kwun Tong A279 and Tseung Kwan O K-Train. Final cab proofs are `ktrain-source-final.png` and `ktrain-bounded-root-final.png`. The attempted Hang Hau/southbound reference captures (`tseung-kwan-o-hang-hau-before.png` and `tseung-south-11200-before.png`) must not be used as proof of a successful location change: hidden previews could update the selection without rendering the new world position. The final southbound 11200 m view is a tunnel location; the authored outdoor interval is 10275–10600 m. This audit does not establish a visual check inside that interval. These are representative views, not exhaustive variant acceptance.

## Verification and delivery

- 284 fast tests, TypeScript checks and six representative staged loader checks passed.
- Source/output audit checked 17,733 original files and 11,776 saved outputs; original downloads remain unchanged. Pane repair also verified all 496 K-Train stage pins.
- Background boundary/reset checks retain sky → black at 8875 m, sky at 12825 m, black at 14525 m and daytime at the sampled NYC start, 1145 m.
- Reconciled stage closure passed: 256 launches, 14 families, 75 variants, 9,913 pins. Live catalog/manifest hashes remained stable during reconciliation. The concurrent seven-variant R46 remastered train owner is preserved.
- Operational geometry, stops, signals and train handling match prior live packages across all 68 pre-existing variants.

Guarded activation replaced only seven original families: five route owners (`island-line`, `nyc-f`, `kwun-tong`, `tsuen-wan`, `tseung-kwan-o`) and two train owners (`a279`, `tseung-kwan-o-k-train`). Original manifest hashes were checked first; backups are in `reference-content/visual-audit/original-content`, with `activation.json` recording the operation. The catalog and all remastered/new families were untouched.

Final live closure passed with the same 256 launches, 14 families, 75 variants and 9,913 pins (2,665,293,550 bytes). The production build passed in 24.74 seconds with the existing bundle-size warning. The final bounded K-Train screenshot records the staged browser review; the live package closure verifies the delivered files.

Work-area commits: background `51fe5a4`, panel fit `9626c60`, animated cab `7f25d7a`, pane recovery `3758799`/`a20068d`, bounded frame `01159f7`. Saved assets are not committed.
