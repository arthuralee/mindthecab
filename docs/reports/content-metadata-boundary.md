# Content-owned metadata and generic application rendering

Requested 26 October; final verification completed 27 October 2026. The previous F naming change put source filename interpretation and route-specific translations in client code. That was the wrong boundary: an authored name change should never require an application release. Arthur explicitly requested correction and prohibited recurrence.

`content/library-metadata.json` now contains the authored route/train titles and explicit city, coverage and shared palette choices. Offline publication consumes these exact identity-bound values; it does not infer labels from filenames. Original source paths, normalized package names, reports and source hashes remain intact as provenance. Catalog launch titles are assembled offline from the authored route/train titles.

The client renders catalog titles verbatim in the library, start/pause menus, accessibility labels and driving HUD. Session loading supplies those titles alongside the unchanged pinned service/train objects. There are no F abbreviation/announcement mappings, city lookups, ID-based edition inference, filename cleanup, checkpoint ID sets or route-specific preview/theme guesses in the application. Palette names are generic `blue`, `red` and `orange`. The obsolete retired-checkpoint appearance selection, camera exception and disabled training fixture/inspection coordinates were removed; current services retain their package-supplied views and operations.

Generic edition decoration uses the explicit `edition` field. Content metadata is HTML-escaped or rendered as text; authoring tables are not imported into browser/Worker bundles. The shared simulation consumes normalized train/route data and contains no selected-train identity exception.

`tools/content/libraryMetadata.ts` is an offline-only authoring step used by family assembly, saved F publication and hosting selection. `tools/hosting/catalog-metadata.ts` is the reusable metadata-only publisher. It whitelists titles/group labels and city/palette/coverage fields, rejects identity/asset/operating edits, preserves catalog order/default/version pointers, records old/new catalogs, guards local owner/catalog state and uses a conditional remote catalog write with exact readback. Future title changes require only a content publication:

```sh
node --import tsx tools/hosting/catalog-metadata.ts local public <new-evidence-directory>
node --env-file-if-exists=.env --import tsx tools/hosting/catalog-metadata.ts remote <new-evidence-directory>
```

Local migration verified all 109 authored launches, 15 owners, 65 saved records, 10,466 pins and 1,486,194,195 bytes. Every owner byte remains unchanged. Production retains 14 route records (12 F offerings), four trains, 74 stable launch links, the Island default and every preceding immutable package version. No scenery, cab, audio, physics, timetable or package asset was uploaded again.

Validation includes 67 focused metadata/labels/session/family/hosting tests, full TypeScript checking and the hosted build. Tests cover unfamiliar content, catalog-only renaming for both unified and canonical-family loading, unchanged pinned source documents, explicit edition/coverage behavior, metadata scope rejection and conditional-write conflicts. Local and production start-screen inspection confirmed the authored F title and R46 name rather than source abbreviations. Active-bundle audits check the current dependency graph for content names/IDs and authoring-table imports. Historical static chunks are retained only for existing tabs and are outside the current dependency graph.

Final production Worker: `15566a35-19a9-4379-a04d-4b1cf8b17c24`. Catalog SHA-256: `9846209a028b7c85d7d3ef0321ec959bf995aea307be29cf77db16d4a31e367b`. All 37 current dependency-graph files passed the content-name/authoring-table audit; six critical JavaScript/CSS files match the frozen build over production HTTP. Production library inspection confirmed all 12 F choices, both announcement styles, both R46 formations and the authored city/title fields. The earlier production start-screen inspection confirmed the same catalog-supplied session names. Package versions, launch bindings and the default remain exactly unchanged.

The project boundary is now explicit in `AGENTS.md`, the workflow and content-format contract. Completed one-off F upload/review launchers were removed; saved assets, provenance, catalog backups and verification evidence remain. Private local/remote readback, bundle audits and deployment records are under `reference-content/library-metadata-correction/`, including `production-verification-final.json`, `active-runtime-audit-final.json`, `production-v2/` and `evidence/production-catalog-labels.png`. No preview server remains running from this work.

## Clean titles and separate edition information

On 23 November 2026 Arthur requested consistent naming after dropping
“[Remastered]” from route titles. The shared train dropdown now also renders the
authored title without a prefix, and displays “Remastered BVE cab” below the
selection using explicit edition metadata. The existing “Remastered BVE route”
detail and original/remastered route grouping remain. Authored 1973 Stock and
A279 titles/group labels drop the remaining “Remastered cab” wording.

The local metadata publication verifies all 235 launches and 39 owners without
changing owner bytes. The scoped production metadata update changes only the
1973 Stock title and its six launch titles: all production titles are now free
of remaster tags. IDs, default, service links and every package version remain
exact, including the just-published Island package. Catalog SHA-256 is
`1d6e905b04a4b99b4b8deb15e82d6d832ccebeb7a92efea9a2d1488de8f03701`.
Worker `5b312ffa-db39-453a-acfe-c53e4063240f` retains all preceding application
resources; all 102 released files pass production HTTP hash verification.

Nineteen focused metadata/label/group tests, hosted build/typechecking, both
fixture tests and the committed fixture browser check pass. The unrelated
Settings test edits remain untouched; the temporary committed-test launcher was
removed. The fixture screenshot and actual production Island library were
visually checked. Private evidence/recovery is under
`reference-content/catalog-naming-2026-11-23/` and
`test-results/catalog-naming-2026-11-23/`; fixture evidence is
`test-results/content-service-5hghN5/`. No package upload or new preview server
was needed.
