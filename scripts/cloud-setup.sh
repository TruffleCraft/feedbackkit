#!/bin/bash
# Prepares a Claude Code cloud session (Ubuntu, repository already cloned) for this repo.
# Run from anywhere: `bash scripts/cloud-setup.sh`. Safe to run again. Does nothing elsewhere.
# It is a script and not a SessionStart hook, because threads in a Claude project skip hooks:
# https://code.claude.com/docs/en/cloud-environments#limitations-in-cloud-sessions
set -euo pipefail

if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  echo "cloud-setup: not a cloud session, nothing to do"
  exit 0
fi

cd "$(dirname "$0")/.."

# The cloud image defaults to Node 22 and keeps 24, our floor, beside it.
[ -d /opt/node24/bin ] && export PATH="/opt/node24/bin:$PATH"
node -e 'if (+process.versions.node.split(".")[0] < 24) { console.error("cloud-setup: Node 24 or newer is required, found " + process.version); process.exit(1); }'

pnpm install --frozen-lockfile

# Playwright's own browser download is not on the default network allowlist, so
# playwright.config.ts uses the Chrome that the image already has.
if [ ! -x "${CHROME_PATH:-}" ]; then
  echo "cloud-setup: no Chrome at CHROME_PATH, 'pnpm e2e' will not start" >&2
fi

echo "cloud-setup: ready with Node $(node -v) and pnpm $(pnpm -v)"
