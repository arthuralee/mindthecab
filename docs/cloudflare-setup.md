# Cloudflare hosting setup

Production is configured as https://mindthecab.com/ with the private `mindthecab` bucket. On 26 October 2026, the existing Island/A246 production listing was retained while the Taipei Nankang/remastered C341 pair was added using a targeted upload. See [Taipei publication](reports/taipei-r2-publication.md) for versions, verification and the private catalog backup. The setup steps below describe initial provisioning; inspect the configured environment and current remote catalog before any further publication.

The 12 retained remastered F services and both R46 formations were subsequently added through a targeted upload, preserving Island, Taipei and the production default. The application was separately deployed for the concise F labels, retaining prior hashed app chunks. See [F publication](reports/f-r2-publication.md) for exact versions, readback and recovery evidence.

The hosting code is ready for a **private R2 bucket** and one **Worker with Static Assets**. No Cloudflare resource has been created or deployed by this repository change. Keep the bucket's `r2.dev` access and custom domains disabled; browser content requests go through the Worker. The Worker currently allows public access. Its `accessAllowed` function is the server-side point for a later entitlement check and runs before package cache reads.

## One-time account setup

1. In Cloudflare, create a private R2 bucket for a preview deployment. Create an R2 S3 API token scoped to that bucket, with object read/write access. Keep its key ID and secret out of Git and chat.
2. Copy `wrangler.jsonc` to ignored `wrangler.preview.jsonc`. Set its Worker `name` and `r2_buckets[0].bucket_name` to your preview Worker and bucket. Keep the binding name `CONTENT_BUCKET` and the Static Assets binding `ASSETS`. If you later add production, use a distinct Worker, bucket and configuration. Avoid pointing preview at the production bucket.
3. Install the repository dependencies with `npm ci`. The publisher uses the included `@aws-sdk/client-s3` npm package; AWS CLI is not required. Install Wrangler locally or run it with `npx` when deploying. Confirm your account ID from Cloudflare; `package.json`'s domain is not proof of domain ownership.
4. Make the preview Worker available at its `workers.dev` URL or a preview hostname. Attach your intended custom hostname only after the preview works and you control that DNS zone.

The Worker reads `content/catalog.json` and `content/packages/...` from its R2 binding. The bucket remains private; do not add a public bucket URL. No database, queue or other service is required.

## Choose and prepare saved content

Display labels, city/coverage fields and palette choices are authored in `content/library-metadata.json`; the application treats identities and source paths as opaque. For a metadata-only change, publish locally with `node --import tsx tools/hosting/catalog-metadata.ts local public <new-evidence-directory>` and to the configured bucket with `node --env-file-if-exists=.env --import tsx tools/hosting/catalog-metadata.ts remote <new-evidence-directory>`. This conditionally updates only catalog metadata and preserves all package versions and operating data. Content renaming does not require an application deployment. See [the boundary correction](reports/content-metadata-boundary.md).

Publication reads the **current saved** `public/content/` packages. It does not import source data, regenerate art or remaster anything. The default accepted Island/A246 launch can be staged alone:

```sh
npm run upload:content:dry-run -- --launch island-line-full-remastered-a246-remastered
```

The dry run copies the selected complete route and train families into a private system temporary folder, verifies every manifest pin and catalog preview, checks the source files did not change during the copy, and prints the staging path, byte counts and planned immutable versions. Review that staged folder and any `IMPORT-REPORT` or `REMASTER` metadata before uploading. Use repeated `--launch ID` flags to add or refresh particular launches. A targeted `--launch` update retains all unrelated remote listings and verifies that a changed shared family still contains variants used by retained launches. Use `--all` when you intend to replace the active remote catalog with the current local selection, including removing previously listed routes or trains. Review the local catalog first to ensure retired Island routes and the original A246 are absent. The publisher never adds entries by scanning source directories.

## Upload packages and activate the catalog

Copy `.env.example` to `.env` in the repository root and fill in your R2 S3 endpoint, bucket and credentials. `.env` and `.env.*` are ignored by Git; only the placeholder `.env.example` is tracked. Keep these variable names as shown, without `VITE_` prefixes, so credentials stay out of the browser build. Both npm upload scripts automatically load `.env` when present using Node's `--env-file-if-exists` flag; use Node 22 or newer:

```sh
npm run upload:content -- --launch island-line-full-remastered-a246-remastered
```

The dry run works without `.env` or credentials. For uploads, you can also supply the same variables through your shell or credential manager; existing shell variables take precedence over values in the file. A real upload still requires credentials and an explicit `--launch` selection or `--all`.

The Node uploader uses the AWS SDK with bounded retries and streams downloads through SHA-256 verification. It uploads each selected family under `content/packages/{routes|trains}/{family}/{version}/`. A version is derived from all saved family file names and SHA-256 digests. Existing objects are read and compared, never overwritten with different bytes. JSON/glTF files also get Brotli sidecars; the original saved bytes remain available and keep their manifest SHA-256 pins. The publisher downloads each uploaded object and checks SHA-256 and byte count. It stores a copy of the previous catalog and a successful upload log in the printed staging folder. Only after every object verifies does it conditionally replace `content/catalog.json` using the remote catalog's ETag **as a concurrency token**, not as a content digest. Upload/readback failures leave the active catalog untouched. If the catalog PUT response is lost, the publisher reads back the catalog and reports success only when its bytes exactly match the intended update; otherwise it reports the error without an unconditional retry. Uploaded unused versions can remain safely in R2. The command never deletes old packages.

The catalog is the sole activation pointer. A running game keeps the package version map it loaded at startup; a new game loads the current catalog. If a launch disappears, the game shows an unavailable selection with a route back to the library. To undo an update, inspect the saved previous catalog and current remote catalog, restore only the intended pointers, and make a conditional catalog update against the current ETag. Retain old version folders for now.

## Build and deploy the application

### Browser analytics

PostHog initializes once from the common application entry point in production builds.
It captures pageviews (including history navigation) and ordinary click interactions;
session replay and surveys are disabled. Development and fixture servers do not load
the SDK, even when analytics environment variables are present. Analytics loading is
asynchronous and a failure does not prevent the library or player from starting.

Set `VITE_POSTHOG_PROJECT_TOKEN` and `VITE_POSTHOG_HOST` in the Cloudflare **build**
environment before running `npm run build:hosted`. For local production builds, put
them in ignored `.env.production.local`. Get both values from the intended PostHog
project's settings; Mind The Cab is project **694046**. These values are public browser
configuration, not R2 credentials or a PostHog personal API key. Builds without both
values omit tracking. Worker runtime secrets cannot configure an already-built Vite
bundle, so changes require rebuilding and deploying the application.

After deployment, load the production site in a clean browser, check that the event
ingestion request succeeds, then verify `$pageview` in that project's live events.
Keep diagnostic visits identifiable by a unique URL query parameter. Do not interpret
an HTTP ingestion response alone as confirmation that the event is queryable.
See [PostHog's JavaScript guide](https://posthog.com/docs/libraries/js).

### Deployment commands

For large content families, `--concurrency 16` increases parallel upload/readback workers; the default remains 4 and the supported range is 1–16. Every object still passes SHA-256 and byte-count verification before the conditional catalog switch. An interrupted upload can be rerun with the same selected packages; verified immutable objects are reused.

Interrupted GET response bodies are read again from the beginning, with a fresh digest, for at most three body attempts. Short bounded backoff complements the SDK's request retries, which stop once response headers arrive. Access errors, different immutable bytes and digest mismatches still fail publication; catalog writes retain their separate conditional/ambiguous-response handling.

When publishing from a reviewed remote snapshot in a shared workspace, pass `--expected-catalog-sha256 <64-character SHA-256>`. The uploader checks the current catalog bytes against that digest before uploading any objects. A mismatch requires reconciling the publication against the newer catalog; the existing ETag condition separately protects changes during upload.

```sh
npm run build:hosted
npx wrangler deploy --config wrangler.preview.jsonc
```

For a Git-connected Cloudflare Worker, set **Settings → Build → Build command** to `npm run build:hosted` and **Deploy command** to `npx wrangler deploy`. The committed `wrangler.jsonc` must name your Worker and bucket; an ignored local preview config is not present in Cloudflare's checkout. Set the root directory to this repository's root. Cloudflare must build the app before deploying because `dist-hosted/` is generated and intentionally excluded from Git. The ordinary `npm run build` generates the local content-inclusive build, not the hosted artifact.

Cloudflare's [Workers Builds settings](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/) define separate build and deploy commands; do not rely on a Wrangler custom build hook for that Git integration. If deployment reports that `assets.directory` does not exist, check that the hosted build command ran successfully first.

`dist-hosted/` contains the Vite app without `public/content/`; do not deploy the ordinary `dist/` build to Static Assets. The Worker binding and Static Assets are deployed together. Deploy code separately from content updates, and keep old hashed application chunks available while existing tabs may still request them. The Worker routes `/content/*` first, returns real 404s for missing content, serves the catalog with `no-store`, and caches complete immutable package responses at the edge. New JSON/glTF uploads have Brotli sidecars, so warm encoded cache hits avoid R2 reads; an older upload without a sidecar can still require an R2 probe. Browser package responses use `private, no-cache` so a later access policy can run on each request. Check `GET`, `HEAD`, ranges, conditional requests, backgrounds, cab assets, scenery, markers and audio on the preview hostname before attaching production traffic.

Cloudflare references: [Worker-first Static Assets](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/), [R2 with the JavaScript SDK](https://developers.cloudflare.com/r2/examples/aws/aws-sdk-js-v3/), [R2 conditional writes](https://developers.cloudflare.com/r2/reference/consistency/).
