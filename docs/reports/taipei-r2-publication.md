# Taipei Nankang production R2 publication

26 October 2026, 22:03 PDT (27 October, 05:03 UTC). Arthur requested uploading the Taipei line to production R2. The saved full Nankang route and retained photoreal C341 are now published through **https://mindthecab.com/**, using the configured private `mindthecab` bucket. The production Worker catalog was compared with the authenticated R2 catalog before publication to confirm the target. Credentials remain in the ignored local environment.

The targeted command was:

```sh
npm run upload:content -- --launch bulk-route-1125d40684657d16-train-trt-c341
```

No application/Worker deployment, source reimport or creative generation occurred. A focused uploader correction sets SVG instrument objects to `image/svg+xml`; production HTTP checks confirm that type for all seven SVGs. The existing publisher uploads immutable family versions, verifies every object by SHA-256 and byte count, and conditionally updates the catalog last using its previous ETag. Old packages are retained.

| Owner | Saved build | Uploaded version |
| --- | --- | --- |
| `routes/route-1125d40684657d16` | `d7652d428f80bd3e142c08b9` | `v-1044dc1b9907b6a82072` |
| `trains/trt-c341-remastered` | `12a7ce85c45b1cad0b9ddc37` | `v-24835c1a6edc2766f58a` |

The selected closure verifies 635 pinned files / 25,950,721 bytes. Including owner manifests and Brotli sidecars, the upload contains **868 objects / 26,680,162 bytes**. Both packages retain their saved bytes: all 2,791 placements, 451 third-rail/pole placements, 11 stops, 44 brightness events, original handling/audio and corrected −0.45 m cab eye x. The retired original C341 is absent from the production selection.

The existing Island Line/A246 catalog entries, launch, package versions and default remain exactly unchanged. Production now lists two routes, two trains and two authored services. The Taipei service is available at [its stable launch URL](https://mindthecab.com/?service=bulk-route-1125d40684657d16-train-trt-c341); its compatible remastered-train URL also resolves through the same pair.

Verification covers 13 hosting publisher/catalog/S3 tests; canonical selected-family validation; uploaded-object readback before activation; exact activated catalog readback from R2 and the production Worker; and 18 Worker-served files checked against their saved hashes, including both manifests, service/train/panel documents, scenery glTF/binary/texture, audio and every SVG instrument. Existing production listings/default/version pointers were compared mechanically.

Visible Codex checks selected Taipei in the production library with only the remastered C341, started its ordinary service after audio loading, and inspected the repaired tunnel at 352.5 m through the live cab. This is a production load/render check, not a new full-route drive, listening acceptance or performance benchmark.

Private evidence and recovery records are in `reference-content/c341-r2-publication/`: `dry-run.log`, `preflight.json`, `remote-before.json`, `upload.log`, `publish-log.json`, `remote-catalog-before.json`, `catalog-next.json`, `verification.json`, and the library/play/tunnel screenshots. The uploader stage is `/var/folders/gh/4zs886pd5n12tks5phn9s0700000gn/T/mtr-hosting-stage-uveaWa`; the persistent private directory retains its catalog backup and publication log. This is scoped publication evidence, not a complete R2 backup.

Previous catalog SHA-256: `0cb488cc3e2453276edf6c04428d974545cc4f1d407dfc51d2395eff395ba70d`. Activated catalog SHA-256: `f657f7b1ce9c062a99772ebc6e6d1372339ffb18c7df088fb88ff64db6a6c4a0`. For rollback, reconcile any newer production changes and conditionally restore only the Taipei pointers/listings from the saved prior catalog. Do not overwrite a newer full catalog or delete versioned objects.
