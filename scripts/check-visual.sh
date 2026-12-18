#!/usr/bin/env bash
set -euo pipefail
version="$(node -p "require('@playwright/test/package.json').version")"
if [[ "$version" != "1.66.0" ]]; then
  echo "Update the Playwright image version in scripts/check-visual.sh to match $version." >&2
  exit 1
fi
docker run --rm --init --ipc=host \
  --user "$(id -u):$(id -g)" \
  -e HOME=/tmp -e ODA_VISUAL_CONTAINER=1 -e PLAYWRIGHT_BROWSERS_PATH=/ms-playwright \
  -v "$PWD:/work" -w /work mcr.microsoft.com/playwright:v1.66.0-noble \
  node node_modules/@playwright/test/cli.js test --config playwright.visual.config.ts "$@"
