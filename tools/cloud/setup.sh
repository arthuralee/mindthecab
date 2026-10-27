#!/usr/bin/env bash
# Prepare the repository's credential-free development fixture in a Codex Linux environment.
set -euo pipefail
cd "$(dirname "$0")/../.."
npm ci --no-audit --no-fund
npx playwright install --with-deps --only-shell chromium
npm run typecheck
npm run test:fixture
