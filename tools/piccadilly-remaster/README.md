# Piccadilly material and station-wall pass

The later [card announcement layer](../content/announcement-layers.md) intentionally changes route audio in both editions. Its exact saved candidate is separate from the visual candidates below. Current owners contain that audio layer; these older visual snapshots retain their original source/parent guards and need an explicit rebase before another visual activation. Do not loosen those guards or use an older visual snapshot to erase newer announcements. Generic family reaggregation preserves and verifies the card layer.

Content-only offline authoring for the saved three-variant Piccadilly family. The explicit source image URLs/hashes and recipes are in `material-plan.json`. It does not alter the application, source library, train, operations or recordings.

The saved candidate is `reference-content/remaster/candidates/piccadilly-material-v5/`. The saved generated sky and exact built-in ImageGen prompt are in `reference-content/remaster/candidates/piccadilly-sky-v1/{london-sky.png,generation.json}`. Saved output files are authoritative. The sky is a general London suburban atmosphere, not a surveyed panorama. Packaging never generates missing images.

Explicit authoring requires a **fresh** output directory and the saved sky plus its adjacent `generation.json`:

```sh
node --import tsx tools/piccadilly-remaster/author.ts public <fresh-candidate> reference-content/remaster/candidates/piccadilly-sky-v1/london-sky.png
```

The author checks every source pin and the family snapshot. It saves six source-image mappings (four unique replacement images), metre-based retaining-wall/ballast UVs, 108 treated mesh mappings, 416 crossed-quad repairs and per-variant coverage. Shared station resources affect all referencing variants; authored placements, alignment and operational documents are checked unchanged. Crossed-quad repair only handles expanded, coplanar, self-intersecting four-corner faces; valid/concave/noncoplanar faces remain. Original UV-to-corner associations and triangle counts stay intact.

Generic saved-sibling packaging consumes the already saved candidate:

```sh
node --import tsx tools/remaster/route-sibling.ts stage reference-content/remaster/candidates/piccadilly-material-v5 <fresh-work-root>
node --import tsx tools/content/preview.ts <fresh-work-root>/public 4197 --isolated
# After runtime review; this registers the local sibling and retains the original.
node --import tsx tools/remaster/route-sibling.ts activate <fresh-work-root>
```

Staging checks candidate pins, source identity, complete closure, operating fields, placement poses, dependency identities and nonvisual asset bytes. Catalog additions clone each existing launch and reuse its accepted train. Activation checks both live and staged hashes, backs up the prior catalog/target and changes only the sibling owner and catalog. A concurrent change requires restaging. Stop previews after review; an activated stage is partial because its owner was moved into `public/`.

Original artwork/signs, passengers, other scenery and remaining inherited import limitations are retained. The Wood Green source dependency `Object/lusigs/tb/shunt_tun.csv` remains genuinely absent with no package-scoped candidate; this pass introduces no new omission or signal substitution. New art awaits user visual acceptance.

```sh
npx vitest run tests/remaster-crossed-quads.test.ts tests/remaster-route-sibling.test.ts tests/piccadilly-rails-recovery.test.ts tests/piccadilly-announcements.test.ts
npx tsc --noEmit --strict --skipLibCheck --target ES2022 --module ESNext --moduleResolution Bundler --lib ES2022,DOM tools/piccadilly-remaster/author.ts tools/remaster/route-sibling.ts tests/remaster-route-sibling.test.ts
```

Runtime and reaggregation evidence, costs and current review status are documented in `docs/reports/piccadilly-material-remaster.md`. Full generic family reaggregation was checked to retain the saved binary hashes and explicit per-variant material/approval evidence. No production upload is part of this pass.

## Station artwork layer

The station-texture follow-up is saved as `reference-content/remaster/candidates/piccadilly-stations-v6/`, layered over the unchanged material-v5 inputs. `station-plan.json` pins 92 source image bindings for 20 underground stations plus shared platform surfaces. New vector-authored art replaces the selected wall atlases, nameboards, roundels and paving; decorative advertisements are new generic designs. Station colour families and simplified tile motifs remain, with original art retained in the original family and saved parent. The other source props, passengers, wayfinding/interchange signs and specialised end pieces remain inherited art.

```sh
node --import tsx tools/piccadilly-remaster/stations.ts reference-content/remaster/candidates/piccadilly-material-v5 tools/piccadilly-remaster/station-plan.json <fresh-station-candidate> [verified-prior-station-candidate]
node --import tsx tools/remaster/route-sibling.ts stage reference-content/remaster/candidates/piccadilly-stations-v6 <fresh-work-root>
```

Authoring saves actual PNG/SVG outputs, dimensions, hashes, source bindings, tool pins and per-stop coverage. The optional texture cache requires the same pinned parent and validates source hashes, actual SVG recipe hashes, saved vector hashes and PNG output pins. A changed recipe rerenders only that image. Alpha is reapplied from the full source UV envelope; it is never inferred from the new artwork or aspect-ratio cropped. Paving retile preserves geometry and the original cross-platform U/safety-stripe positions. Exactly matched opaque source cream infill is calibrated to the corresponding ceiling palette; textured, dark, coloured and transparent materials remain untouched.

Packaging only copies saved outputs. It refuses a layered update if the live remaster differs from both the recorded parent and the exact saved output. A deliberate future rebase requires comparing and pinning the current parent, rather than overwriting newer art. Original services and accepted train selection remain unchanged. `STATIONS.json`, `STATION-MAPPINGS.json` and `station-approval.json` are explicit per-variant evidence, retained by generic family aggregation. The current candidate awaits user visual acceptance.

Additional checks:

```sh
npx vitest run tests/piccadilly-station-uv.test.ts tests/piccadilly-station-materials.test.ts tests/remaster-texture-alpha.test.ts tests/remaster-route-sibling.test.ts
```

See `docs/reports/piccadilly-station-textures.md` for the in-app review, preservation checks, resource costs and scoped local activation. No source import, generated binary or one-off launcher belongs in Git.
