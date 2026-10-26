# Cloudflare hosting plan

Use **Workers Static Assets for the application, private R2 for published game content, and one Worker for content delivery**. Start with public access, retain the same delivery path when subscriptions arrive, and publish saved content from the laptop independently of Git. No database or content-management dashboard is needed for the first release.

This plan targets the repository at `e9c1bcb1799b9e71b801e74b68ca436a9fde0e04` on 25 October 2026. It proposes implementation work; it does not provision or deploy infrastructure.

## Current system

| Area | Current implementation | Hosting consequence |
| --- | --- | --- |
| Application | Vite, TypeScript and Babylon.js; entry point `src/main.ts` dynamically loads the library or simulator | Build and deploy static HTML/JS/CSS. No persistent game server is required for the current simulation. |
| Content | Ignored `public/content/` tree: 11,181 files, 2,780,053,812 bytes, approximately 2.59 GiB | Upload separately to R2. A clean Git checkout cannot reconstruct reviewed content without recovering saved packages. |
| Catalog | Schema 1; 260 authored launches, 56 route entries, 25 train entries; additional compatible pairings can be derived at runtime | Preserve launch IDs and compatibility aliases. These counts do not mean every entry is suitable for the public launch. |
| Packages | Shared route/train families, schema 2 manifests, variants and family-owned hashed assets | Publish complete selected families with their dependency closure. Preserve original/remastered family independence. |
| Streaming | `sceneryWindow.ts` and `importedWorld.ts` window scenery for original and remastered routes alike | CDN delivery fits the runtime, but startup still fetches route metadata, cab resources, backgrounds and audio. It is not exclusively demand-loaded. |
| Large metadata | Largest file is a NYC F `service.json` at 17,664,387 bytes; audio starts prefetching with six workers | Compression and cold-start measurement matter alongside asset caching. Downloading less does not remove JSON parsing or audio decoding costs. |
| Integrity | Canonical package paths, byte counts, SHA-256 pins, ownership and dependency checks | Preserve those checks across hosting; do not rewrite served JSON casually. |
| Build | Default Vite build copies `public/`, including content, into `dist/` | Add a deployment build that excludes game content from Static Assets. |
| HTTP | `src/server/contentCompression.ts` is Node middleware for Vite dev/preview and matches legacy `/content/remastered/<hash>/` paths | It neither covers the current family layout nor supplies a Cloudflare production server. |
| Deployment | No Wrangler configuration or Cloudflare deployment workflow | Add these deliberately, with separate preview and production bindings. |

The current default is `island-line-remastered-a246-remastered`. The original A246 is retired; hosting must not restore it from historical source imports. Follow [content workflow](content-workflow.md) and [shared publication precautions](agent-handoff.md). Packaging consumes saved, reviewed assets and must not invoke creative generation.

## Request architecture

```mermaid
flowchart LR
    B[Browser] -->|HTML, JS, CSS| S[Workers Static Assets]
    B -->|Release bootstrap and content URLs| W[Worker]
    W --> A[Access policy: public initially]
    A --> C[Edge cache lookup]
    C -->|Miss| R[Private R2 bucket]
    R -->|Stream response| W
    L[Local release publisher] -->|Verified immutable snapshot| R
```

Use the same origin for application and content. `package.json` names `mindthecab.com`; confirm the account, zone and DNS before selecting the production hostname. A preview hostname uses a separate Worker and bucket. The app and Worker can be built from Git; content is uploaded from saved local packages.

Proposed routes:

| Request | Behavior |
| --- | --- |
| `/` and built app assets | Static Assets delivery; no content authorization needed for the app shell |
| `/api/release` or `/api/release?release=<id>` | Worker returns current or explicitly requested available release metadata: ID, protocol and expiry; unknown IDs return 404, known expired IDs return 410; always `Cache-Control: no-store` |
| `/releases/<releaseId>/content/...` | Worker validates release/path/access, checks its edge cache, then streams an R2 object on a miss |
| Unversioned `/content/...` in hosted mode | Explicit error, never an alias to the latest release |
| Missing content, unknown release, unsupported methods | Real error status, never the application's HTML fallback |

Configure selective `assets.run_worker_first` routing for `/api/*`, `/releases/*` and `/content/*`, including their exact roots if needed by the routing matcher. Keep every content file out of the Static Assets directory. Route other requests to Static Assets with ordinary 404 handling; the current query-string navigation does not require a catch-all SPA fallback. Cloudflare supports [selective Worker-first routing](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/).

Disable public bucket access, both `r2.dev` and bucket custom domains. A Worker custom domain is separate from a public R2 custom domain. Any alternate Worker hostname must enforce the same policy or be disabled. Serve only recognized release content paths, not arbitrary bucket keys or directory listings.

## Pin each session to a content release

Asset filenames are often hashed, but `catalog.json`, family `manifest.json`, and variant `service.json`/`train.json`/`panel.json` URLs are mutable. Uploading over those keys can mix versions during a play session. Existing SHA checks detect some mixing but cannot make publication consistent.

Keep canonical URLs **inside content bytes** unchanged. Add a small client transport module, proposed as `src/client/contentTransport.ts`, that maps a validated logical URL to a versioned network URL:

```text
Logical: /content/routes/island-line-remastered/manifest.json
Network: /releases/20261025-<inventory-digest>/content/routes/island-line-remastered/manifest.json
R2 key:  releases/20261025-<inventory-digest>/content/routes/island-line-remastered/manifest.json
```

At hosted startup, initialize transport before importing the library or simulator. Resolve `/api/release` once, or resolve an explicit `?release=<id>` through `/api/release?release=<id>`. Pin that ID in page memory and preserve it in Play, restart and return-to-library navigation. A deep link without a release selects the current release. Do not use a shared mutable cookie/localStorage value for release selection: two tabs may legitimately play different releases.

Keep ordinary `npm run dev` working with identity transport and local `/content/` URLs. Synthetic mode can bypass content bootstrap. Use an explicit hosted build setting rather than silently falling back to local/latest content after a production error.

Apply transport at **every network boundary**, not through a global `fetch` monkey patch:

- Catalog and pinned JSON: `libraryMain.ts`, `sessionContent.ts`.
- Scenery, backgrounds and glTF dependencies: `importedWorld.ts`.
- Source/saved cabs and dependencies: `sourceCab.ts`, `savedCab.ts`.
- Images, marker cards and library previews: `cab.ts`, `normalizedCab.ts`, `importedMain.ts`, `libraryMain.ts`.
- Sound requests: `audio.ts`.

Resolve relative glTF URIs against the canonical logical base, validate ownership/pins, then map to network URLs. Preserve digest checks over the original decoded bytes. CSS backgrounds, Babylon texture loaders and `Image.src` need mapping too; wrapping `fetch` alone misses them. Preserve current catalog and manifest schema/identity guards rather than loosening them to accept arbitrary remote URLs.

Include a content-protocol version in release metadata. The initial client accepts protocol 1 and fails with a clear reload/unavailable message for incompatible content. Any later breaking format change requires a coordinated application/content deployment; do not activate incompatible content beneath an old client.

## Releases and local publication

Start with immutable **full snapshots of selected families**. Cross-release deduplication can wait. Three copies of the complete current tree are about 7.8 GiB before compression copies and other storage. Keeping only the initial reviewed selection will use less. R2 is the serving store, not the only backup of source or remaster work.

Proposed bucket structure:

```text
releases/<id>/content/catalog.json
releases/<id>/content/routes/<family>/...
releases/<id>/content/trains/<family>/...
release-records/<id>/inventory.json
release-records/<id>/ready.json
```

Inventory records include canonical path, original SHA-256, bytes, MIME type and optional compressed representations. Administrative release records are not served through the content route. Use a release ID derived from an inventory digest plus a readable timestamp. Once complete, a release is never overwritten.

Add `tools/hosting/` commands with these responsibilities; names below are proposed, not existing scripts:

1. **`hosting:stage`** reads a small Git-tracked release selection file, freezes a private snapshot outside `public/content`, and records catalog/family digests. Compare the live catalog and manifests before and after the copy; abort and reconcile if they changed. Run `verifyCanonicalContent(stagedPublicRoot)` on the snapshot. Never publish directly from a moving shared workspace.
2. Select the reviewed route/train families and catalog entries for the initial friends release. Validate defaults, authored pairings, derived remastered combinations and legacy aliases. Explicitly check catalog preview-image existence and ownership against package pins: the canonical verifier does not traverse catalog presentation fields. Export only selected families, with every pinned file. A full family is the initial publication unit: hiding a variant in the catalog does not make its files private. If finer exclusion becomes necessary, implement a verified family projection with regenerated pins instead of deleting dependencies by hand.
3. Audit the selected package metadata for local paths/internal reports before publishing; use a deterministic offline transformation with new hashes if anything must be removed. Keep work-in-progress statuses and private archives outside the release. Do not silently alter content responses at the edge.
4. Generate the inventory and optional compression copies, then **`hosting:upload`** sends the snapshot to a new R2 prefix through its S3-compatible API. Use bucket-scoped credentials outside Git, bounded concurrency, retries and create-only writes. Resume only when the already-uploaded object's verified identity matches; never overwrite a conflicting object. Cloudflare documents [S3 CLI access](https://developers.cloudflare.com/r2/examples/aws/aws-cli/) and [atomic conditional writes](https://developers.cloudflare.com/r2/reference/consistency/).
5. Verify remote object count/size and stream-read SHA-256 verification against the inventory before completion. Do not treat an S3 ETag as a content SHA-256. Write `ready.json` last. A failed/partial upload remains unreachable because no deployed Worker configuration allows its release ID.
6. **`hosting:activate`** verifies the ready record and deploys the Worker/app with a small `ACTIVE_CONTENT_RELEASE` and `AVAILABLE_CONTENT_RELEASES` configuration. Each release record includes its protocol and expiry; the active release has no expiry until superseded. This deployment is the activation point. The Worker reads that configuration directly; no database lookup or R2 pointer read is needed on every asset request. Keep release IDs and inventory digests in a small Git-tracked publication record.

Serialize production activations through one publisher initially. Record the expected deployed version and stop if it changed before activation; this is a conflict detector, not a substitute for a deployment lock. If multiple people later publish, put activation behind a serialized CI job. Remaster preparation and uploading independent release IDs can remain parallel.

App deployment and content preparation remain separate commands. A Git push must not accidentally run imports, regenerate remasters, or replace the active catalog. There is no public upload API.

## Streaming, caching and compression

For each content GET/HEAD, perform path validation, available-release validation and access policy **before** any cache lookup or conditional response. Reject encoded traversal, unexpected separators, unrecognized prefixes and paths outside the selected release. Key cached responses by environment/host, release ID, canonical path and negotiated encoding; reject unnecessary query parameters so they cannot create arbitrary cache variants.

Use the Worker Cache API for shared successful asset responses. It is local to a Cloudflare data center and does not provide Tiered Cache through `cache.put`; do not assume a fixed hit rate or automatic cross-region cache warming. R2 bindings do not themselves populate the CDN. See [Cache API behavior](https://developers.cloudflare.com/workers/runtime-apis/cache/).

Keep two cache policies explicit:

- The **internal edge copy** is immutable and publicly cacheable under its release-specific key, without user data or `Set-Cookie`.
- The **browser response** starts with `Cache-Control: private, no-cache`, allowing storage but requiring revalidation. That preserves the ability to check authorization on later requests. Return 304 only after access validation. Downloads already received while public cannot be revoked.

Do not enable a cache layer that returns protected responses before invoking the Worker. Auth failures, private API responses and missing objects use `no-store`. Keep cache writes best-effort through `ctx.waitUntil`; a cache error must not prevent an otherwise valid asset stream. Avoid whole-object buffering in the Worker and test backpressure during concurrent cold misses. Ordinary public-mode content requests still invoke the Worker with this architecture; cache hits save R2 reads and latency, not Worker invocations.

Precompress large JSON/glTF during staging, preserving identity copies. Add binary/WAV compression only if measured savings justify another stored representation; JPEG/PNG normally need no extra copy. Negotiate encoding correctly, set `Content-Encoding`, MIME, `Vary: Accept-Encoding`, and representation-specific ETags, and use [`encodeBody: "manual"`](https://developers.cloudflare.com/workers/runtime-apis/response/) for already-compressed bodies. Browser decoding must yield the exact bytes expected by existing SHA-256 pins. Do not compress multi-megabyte content on every Worker request.

Support GET/HEAD, conditional requests and single byte ranges with correct 200/206/304/416 behavior. Initially bypass edge storage for range responses and use identity bytes for ranges; never cache a partial body as a full response or an empty HEAD as a GET. Define multi-range handling explicitly. Use the [R2 Workers API](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/) to stream object bodies and perform range reads. Validate behavior on the deployed custom domain, not only in local emulation.

## Public now, subscriptions later

The initial access policy is an explicit server-side `public` mode. The future `subscriber` mode must fail closed until its verifier is configured. This is an architectural seam, not a claim that a subscription service already exists.

Later add sign-in, billing webhooks and entitlement storage. The Worker can validate a short-lived signed entitlement cookie locally before cache lookup, avoiding a billing/database request for every file. Use secure, HttpOnly, same-site cookies and keep user-specific data out of shared asset responses. Refresh and revocation semantics need a stated bound: an issued token remains usable until expiry unless a revocation check is added. Billing webhook signature checks and idempotency belong in that later work area.

Before enabling subscriber mode, add centralized 401/403 handling and session refresh for JSON, audio, scenery and browser-managed image/texture requests. In particular, `audio.ts` currently catches failed requests as unavailable optional audio; expired access must instead produce an actionable session-expired state. Pause and retry/reload through the shared session flow rather than continuing a broken journey. The release stays pinned across token refresh.

Test access denial on warm cache hits, HEAD, ranges, 304 paths, old releases and alternate hostnames. Switching off public mode must protect retained old releases too. This remains subscription access control for downloadable client assets; it cannot prevent a previously authorized player from keeping downloaded copies.

## Deployment and recovery

Add `wrangler.jsonc`, a Worker entry point and an isolated Worker TypeScript configuration. Pin the compatibility date and tool versions. Bind separate preview/production R2 buckets; keep secrets out of client `VITE_*` values. Add a hosted build such as `build:hosted` with `copyPublicDir: false` and explicit inclusion of any non-content public files. Assert the resulting static bundle contains no `/content/` tree. Leave the current local build/preview behavior usable.

Deploy Worker and app assets together using ordinary full deployments initially. Do not introduce gradual percentage rollouts: successive asset requests could reach versions with different available-release configurations. Keep previous app JS/CSS chunks available for retained sessions, because `src/main.ts` uses dynamic imports and a new build can otherwise remove a chunk an open tab has not loaded yet. A small deployment artifact store and assembly step can carry forward previous hashed app assets without retaining old `index.html` as the current entry point. Apply the same retention window to app chunks and their compatible content releases.

Start with seven days of retention after a release is superseded, including its compatible app chunks; do not delete solely because the latest release is healthy. This bounds how long an old tab is supported. The Worker checks expiry before cache access and returns 410 for known expired releases. Retain small expired-ID records after deleting their objects; an unknown ID returns 404. In the initial public client, a shared release-unavailable action pauses playback and offers “Open current library”; do not silently switch an ongoing session to different content. Browser-managed image/texture failures can consult the pinned release bootstrap to distinguish release expiry from a missing individual asset. Scenery/audio must not absorb an expired release into infinite retries or silent muting. Record each deployment's app commit, content inventory digest, Cloudflare version and retained release set.

Rollback changes the active release and compatible app while retaining any releases still needed by existing sessions. Build a rollback deployment from the previous known-good artifact plus the necessary retained assets/configuration. A blind Worker-version rollback may drop a newer release from the allowlist or lose its app chunks. If a defective release must be revoked immediately, make that explicit and prompt its sessions to restart.

Keep local source imports, reviewed masters and unfinished candidates backed up separately from the laptop, along with the published release artifacts. Git stores scripts, selection configuration, small provenance/status records and publication history. Track remaster progress in a simple local JSON/YAML registry or existing reports; it need not become a runtime database. Only approved saved outputs enter a release.

## Implementation work areas and acceptance

Each row should be a focused, verified commit. Deploy the friends preview after the first five; subscription integration is a separate later milestone.

| Work area | Changes | Acceptance |
| --- | --- | --- |
| 1. Separate hosted build and snapshot | Hosted Vite mode, selection file, stage/inventory tool, private staging output | Clean app-only build contains no game binaries; staged families pass canonical verification; concurrent source changes abort staging; existing local preview still works. |
| 2. Pin client content transport | Bootstrap before imports; map all URL consumers; preserve release in navigation and hashes; share release-unavailable handling | Unit checks for URL/URI mapping and ownership; browser trace shows every content request uses one release, including images/audio/nested glTF; two tabs can use different releases; expiry pauses playback with a recovery action; local mode passes. |
| 3. Serve content through Worker | Routing, R2 binding, explicit public policy, edge cache, compression/HTTP semantics | Integration tests cover missing/path escape/method errors, encoding and digest round trips, HEAD/ETag/range behavior, warm/cold cache and fail-closed subscriber mode. No HTML body returned for missing content. |
| 4. Publish and activate safely | Upload/resume, remote verification, ready record, environment config, deployment and retention records | Interrupted upload cannot become active; mismatched resume fails; only completed allowed releases serve; activation preserves existing sessions; rollback and expired-release behavior verified. |
| 5. Preview and production runbook | Account/domain setup, deployment commands, smoke tests and bounded diagnostics | A real custom-domain preview passes the checks below; document the exact selected catalog and known limitations before production activation. |
| Later: subscriptions | Identity, payments, entitlement issue/refresh/revoke, session-expiry UX | Unauthorized requests fail even on warm caches; refresh preserves release; paid/cancelled/expired states and webhook retries work. |

For the hosted preview, run typechecking, existing relevant tests and the production build, then use a visible browser for representative original and remastered routes, the default Island/A246 pairing, a large NYC service, animated/saved cabs, markers, backgrounds, audio and scenery loading during a drive. If the public catalog is remastered-only, exercise other loaders with private fixtures rather than exposing unreviewed routes. Integrity and loader success do not replace visual/listening acceptance.

Record cold and warm transferred bytes, request count, time to controls usable, scenery readiness, console/network failures, Worker CPU, cache hits and R2 reads. Compare against the local production build on a stated network/device profile. Set a startup target after that baseline; the current 17 MiB metadata file prevents promising instant startup from CDN choice alone. Collect aggregate diagnostics without cookies, tokens or source payloads, and configure spending/error notifications.

Account setup still needs the chosen Cloudflare account, confirmation of Workers Paid and R2 availability, preview/production hostnames, and a reviewed first catalog selection. No account resources or current billing entitlements were inspected for this plan. The first release can use the current default Island remaster and accepted A246 if the selection review confirms their saved output; do not publish the entire working catalog by accident.

## Verification of this plan

Repository inspection covered runtime fetch paths, family schemas, canonical verification, Vite build behavior, publication scripts, current catalog/files and handoff precautions. Cloudflare routing, R2 consistency, caching and response behavior were checked against the official documentation linked above. On 25 October 2026, `npm run verify:library` passed for 260 launches, 16 families, 79 variants and 11,162 pinned files (2,760,980,781 bytes); `npm run typecheck` also passed. The complete directory count above includes files outside that pin count. Hosted behavior is acceptance work, not an existing capability.

An independent GPT-6 Astra review found no architectural blockers. Its clarifications on retained-release lookup, initial expiry handling, catalog preview checks and full deployments are incorporated above.
