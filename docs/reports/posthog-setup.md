# Mind The Cab PostHog setup

8 November 2026. Production analytics is installed and verified in PostHog project
**Mind The Cab / 694046**. The earlier Cloudflare history records a PostHog Worker
secret addition on 28 October, but neither the current source nor the preceding live
application initialized the browser SDK. Worker runtime secrets cannot substitute
for Vite build environment variables.

The common entry point now loads `posthog-js` 1.447.3 asynchronously in production
when both `VITE_POSTHOG_PROJECT_TOKEN` and `VITE_POSTHOG_HOST` are configured. The
project's real values are saved in ignored `.env.production.local`; source and the
example environment file contain no token or host defaults. Pageviews and click
autocapture are enabled; session replay and surveys are disabled. Development and
fixture servers do not initialize analytics, and SDK initialization failure does
not prevent player startup. The production SDK retains its default bot filter.

Worker version **aa9722e2-5cfd-4055-aac4-0a70a952605d** replaces
`43e3018a-f9e5-4641-80c8-37e8815226c4`. The deployed artifact was frozen independently
of the shared build directory and retains all 37 files in the preceding live app
dependency graph (31 copied into the new build). Production HTTP verifies the new
index and all 37 retained hashes. The content catalog SHA-256 remains
`474abd1b671726e8cc3d7526d5b71b2012709b55b994c00b97f685900a61b7b4`.
No content was uploaded or catalog pointer changed.

An ordinary in-app browser visit to
`https://mindthecab.com/?analytics_check=setup-20261108` produced queryable
`$pageview` events at **19:39:55.977 and 19:40:05.919 UTC**, and the route selection
produced a queryable `$autocapture` click at **19:40:43.363 UTC**, all with SDK
1.447.3. Those are identifiable verification visits, not organic traffic.

Validation:

- Six analytics tests and TypeScript checking pass; the hosted build passes.
- Fixture integrity/reproducibility and full fixed-step driving pass. The committed
  browser fixture check passes, with driving/tunnel screenshots inspected, no
  external requests and no runtime/audio/resource errors. Evidence:
  `test-results/content-service-hZ7qFS/`.
- The working browser test separately times out at the pre-existing uncommitted
  Settings addition. It was left untouched; a temporary copy of the committed
  browser test was run and removed afterwards.
- The actual production bundle reaches the fixture's Start screen and serializes
  a pageview correctly with all vendor requests intercepted. This isolated
  automation needed a test-only bot-filter override and a manual pageview, so it
  is transport/startup evidence; automatic capture is established by the real
  production events above. Evidence: `test-results/analytics-local-2026-11-08/`.
- Full suite: 652 pass; the known LT1973 saved-cab pairing assertion remains
  `expected 3, received 6`. No new test failures were introduced.

Deployment log, previous index/catalog/assets, frozen release, exact PostHog event
rows, production HTTP verification and screenshot are saved under
`test-results/posthog-release-2026-11-08/`. No one-off executable tooling remains,
and the preview servers and test browsers were stopped.

For future Git-triggered builds, configure the same two public values in
Cloudflare's **build** environment before rebuilding. That remote setting was not
changed by this deployment: the saved Wrangler login receives a 403 from the Builds
API and the browser dashboard requires sign-in. The local production environment
is configured and the current live deployment is verified. See the
[hosting instructions](../cloudflare-setup.md#browser-analytics).
