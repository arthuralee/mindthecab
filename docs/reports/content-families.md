# Family package migration verification

25 October 2026. Source inputs are the saved canonical playable packages; no BVE reimport, asset generation or remaster authoring occurred.

The staged conversion retains all 256 launch IDs, 50 route variant IDs and 18 train variant IDs. Five base railway families and two remastered siblings produce seven route owners. Five base train families and the separate A246 remaster produce six train owners, including standalone Tung Chung. Catalog schema remains 1 with explicit family annotations; disk owners use schema 2 with variant records.

The source public content snapshot contained 152,256 files and 8,365,709,532 bytes. Final family staging contains 8,608 files and 1,919,807,782 bytes including variant provenance metadata: approximately 77.1% fewer bytes and 94.3% fewer files. Content-addressed asset identity is scoped to a family; originals and remastered siblings have independent copies. JSON/glTF dependencies are rewritten before computing content hashes.

Full staged verification passed: 256 launches, 13 family packages, all 68 variants, 8,594 pinned files and 1,904,481,695 pinned bytes. This includes every unpaired train. All 59 existing variant IMPORT-REPORT.md files remain associated with their variant, and all three existing variant REMASTER.md files remain saved. Thirteen family import summaries and three remastered-family summaries supplement the retained source evidence. Source manifests supply each variant's provenance and source build identity.

Focused tests verify rewritten glTF and texture deduplication, deterministic repeated aggregation, same-ID family/variant overlay preservation, pin rejection, all-variant closure verification and cross-family reference rejection. Publication tests cover bulk registration/revocation, standalone trains, standard runtime session loading, and saved remaster publishing. TypeScript checking passed. Integrity checks do not establish visual or listening approval.

`npm run migrate:families -- <separate-staging-public-root>` stages and verifies only. Adding `--activate` retains a recoverable copy under `reference-content/family-migration-snapshots/` before switching public content. Bulk and curated/remaster publication stage their flat updates away from existing families, reconcile catalog entries, then use the same aggregation and verification transaction. A partial update supersedes matching stable variant IDs and retains the other variants and unrelated original/remastered siblings. Publication snapshots remain private under `reference-content/`.

The verified preparation used `reference-content/family-migration-stage-v2/public`. Activation is a separately coordinated final step; this record does not claim that staging alone changed the public tree. The final migration JSON report and runtime semantic comparison provide activation evidence when performed.
