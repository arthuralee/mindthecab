# A279 driving-view candidate

`author.ts` explicitly authors saved glTF node transforms and static material factors from the installed, pinned `a279` family. It does not change the renderer, schemas, route data, textures or recordings. Its shell mapping rejects a changed source mesh. Existing saved candidates are never overwritten.

The reviewed output is private `reference-content/remaster/candidates/a279-framing-v2/`, containing a complete independent `a279-remastered` family. V1 and exploratory captures are retained as earlier evidence. Restore these saved inputs on another checkout before publication; ordinary packaging must not recreate them from a recipe.

`node --import tsx tools/a279-remaster/publish.ts` verifies the saved closure, source identity, unchanged train handling/audio, texture/recording hashes, instrument bindings and all inherited route pairings. `--activate` installs only this family and its two catalog items, preserving originals and default services. It rejects a concurrent catalog/owner change and retains a recoverable family/catalog backup. It never calls the authoring function. No hosted upload is performed.

Variants retain their exact source compatibility:

| Source configuration | Remastered configuration |
| --- | --- |
| `a279` | `a279-remastered` |
| `train-kwun-tong-line-a279-a262` | `train-kwun-tong-line-a279-a262-remastered` |

Review status remains awaiting user review. The saved owner includes pinned `REMASTER.md`, `candidate.json`, `approval.json` and inherited import reports. The source assets, mappings, parameters and hashes are recorded there. A new appearance requires new saved outputs and review; do not infer acceptance from the original or another train.

The shortened prepared Tsuen Wan route was retired on 26 October 2026. Its train configurations remain saved, but have no active pairings. The full-source configuration retains both full-route Kwun Tong/Tsuen Wan pairings.

Run `BASE_URL=http://127.0.0.1:<port> node tests/browser/a279-framing.mjs` against a visible preview. It captures matching normal-play source/candidate frames, drives a short departure, checks speed/pressure/handle rotation and door-state changes, loads both surviving full-route pairings and checks 4:3 framing. The Island comparison is a separate paused 700 m inspection. Evidence is private under `reference-content/evidence/a279-framing/`; this is bounded runtime verification, not full-route or listening acceptance.
