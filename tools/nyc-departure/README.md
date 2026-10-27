# Departure scenery authoring

This tool authors source-bound static scenery replacements for the F/R46 departure view and continuation to West 8th. It never edits the source R46 cab, train, signal bindings, simulation or audio.

`node --import tsx tools/nyc-departure/author.ts` is an explicit creative export. It consumes the saved brick/facade images and reviewed concrete/paint maps; it does not invoke generation. Ordinary content packaging must consume the saved candidate, never run this command. The authoring source is the archived combined package under `reference-content/staging/public/content/library/nyc-f-r46/`; canonical `public/content` now contains only family packages. Missing ignored source/candidate inputs must be recovered, not recreated as part of a verification run.

Saved outputs live in ignored `reference-content/remaster/candidates/nyc-departure-v1`. Manifest entries carry source asset IDs/hashes plus exact source placement IDs and SHA-256 hashes of `JSON.stringify(originalPlacement)`. Scoped anchors start at 1125 because 25 m modules span the actual 1145 departure position; the upper anchor bound is 1725. Three existing Stillwell entries and their saved dependency resources are copied byte-for-byte from `nyc-source-v1`; the old authoring command is never run.

Source track top quads determine the centerline, running elevation and rail width. Added heads, webs, feet, plates and fasteners follow those straight or precurved source segments. No procedural route alignment is substituted. Original ties, third rails, sidewalks and engineering footprints remain. Added steel angles and bolt heads follow source green panel edges, including the elevated railway visible over West 8th.

Facade detailing follows source UV opening rectangles. The F tower uses the saved restored wide and narrow facade images; trim and mullions add physical depth. The D tower uses its saved restored facade photograph under dimensional frames. Roof color and steel treatment are authored interpretations, not surveyed material specifications. No new signs are invented. The two source states of the double signal at 1155 m receive append-only opaque housings. All original glTF arrays remain exact prefixes, retaining their lens/glow geometry, materials and state bindings; other signals remain original.

Verify with:

```
npx vitest run --config tools/nyc-departure/vitest.config.ts
node --import tsx tools/nyc-departure/verify.ts
npx tsc --noEmit --target es2022 --module esnext --moduleResolution bundler --strict --skipLibCheck tools/nyc-departure/author.ts tools/remaster/sourceMeshDetails.ts tools/nyc-departure/verify.ts tools/nyc-departure/geometry.test.ts tools/remaster/signalHousing.ts tools/nyc-departure/signal.test.ts
```

The saved glTF verifier checks unique file locks, confined transitive resources (including symlinks), finite vertex attributes and triangle winding relative to exported normals. It permits retained original source defects only where remaster counts do not exceed original counts. Current imported 117L geometry contains 140 normal/winding disagreements and several degenerate source triangles; new detail must not add these.

Candidate approval remains `awaiting-user-visual-review`; export and integrity checks do not approve the art. Runtime evidence and current package verification are recorded by the integration agent under `reference-content/evidence/nyc-departure/` and the departure package report. Use actual cab views at 1145, 1250, 1450, 1650 and 1720 plus motion through the sample when reviewing. Review restored facade joins, sill/mullion depth, rail seams, steel detail and runtime costs before expanding scope.

The browser view harness defaults to a visible headed Chrome window, brings each page forward and requires the world canvas hash to change after each reference-camera move while the simulation snapshot stays unchanged. `HEADLESS=1` is an explicit diagnostic option; it does not establish visual acceptance. `tools/ui/capture-library.mjs nyc-f-remastered` writes private review captures by default, briefly verifies a changed 1250 m canvas and restores the actual 1145 m starting view before capture. It does not update the live preview or publish a package.

`material-check.mjs` validates runtime diagnostics against hash-pinned canonical source/candidate glTF declarations. Only the exact material prefixes of the two known 1155 m source signal states can retain unlit flags. The complete runtime material multiset must match; authored scenery/casing must remain lit with environment and unit alpha. Existing pinned cutout scenery is permitted, while the appended signal casing is strictly opaque. The browser view harness runs this check for candidate-only quick checks as well as full A/B captures.
