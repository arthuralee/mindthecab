# Saved photographic cab siblings

`photo-cab.ts` authors standard normalized cab data from explicit source owner pins, saved RGBA artwork, generation provenance, exact instrument registrations and source-to-sibling variant mappings. It does not generate artwork, modify the renderer or change train handling/recording selections.

```sh
node --import tsx tools/remaster/photo-cab.ts author <public-root> <pinned-plan.json> <fresh-candidate>
node --import tsx tools/remaster/photo-cab.ts stage <saved-candidate> <fresh-work> [public-root]
node --import tsx tools/content/preview.ts <work>/public 0 --isolated
node --import tsx tools/remaster/photo-cab.ts activate <work>
```

Authoring verifies the actual artwork dimensions/hash and a genuinely transparent forward opening, retains source train documents apart from display identity, copies source assets into a self-contained sibling and saves exact speed, MR/BC and door-state bindings. The new photographic presentation replaces source animated/saved-cab presentation only in the sibling. The existing shared cab-lighting binding applies; absent route brightness cues remain absent. Physical handle/button artwork stays static unless separately authored through supported controls.

Staging verifies all saved output pins, source owner identity, unchanged handling/formation/sound roles, original media bytes and exact `remasterOfTrainIds` compatibility. Every original source pairing must remain available. It never infers compatibility from a family title or invents a missing pairing. Activation rechecks source/target/catalog hashes, verifies the complete library and retains a recoverable scoped owner/catalog archive. Originals remain available pending explicit retirement.

Current plans/candidates:

| Scope | Plan | Authoritative saved candidate |
| --- | --- | --- |
| Five Tseung Kwan O K-Train formations | `content/remaster-cab-plans/tseung-kwan-o-k-train-v2.json` | `reference-content/remaster/candidates/tko-ktrain-photo-v3/` |
| Tung Chung K-Train | `content/remaster-cab-plans/tung-chung-k-train-v3.json` | `reference-content/remaster/candidates/tung-chung-ktrain-photo-v4/` |

The unchanged shared artwork and built-in ImageGen prompt are saved in `reference-content/remaster/candidates/ktrain-photo-v1/{cab.png,generation.json,reference.json}`. Earlier candidates retain source/media snapshots and review evidence; they must not overwrite a later source update. Packaging consumes saved files, never regenerating the image. The Tung Chung source has no normalized cab or authored route pairing; its shared interpretation is not independently verified hardware. Its diagnostic review uses a private temporary pairing and does not add compatibility to the installed catalog.

`tests/browser/review-content-services.mjs <plan.json> <fresh-evidence>` checks explicit normal-player launches, optional ordinary-control driving, actual cab-canvas changes during braking and audio/resource errors. A plan can request library-selector navigation with explicit `familyId`/`routeId`; all content choices remain outside the test implementation. See [browser review](../../tests/browser/README.md) and the [remaining-library report](../../docs/reports/remaining-library-remasters.md). Stop previews after review. User visual/listening acceptance remains separate from these checks.

Checks: `npx vitest run tests/remaster-photo-cab.test.ts`, strict standalone TypeScript checking, inherited-pairing verification and actual source/remastered-route browser review.
