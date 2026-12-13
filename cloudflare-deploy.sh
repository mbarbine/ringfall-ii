#!/usr/bin/env bash
# cloudflare-deploy.sh
set +x
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"

usage() {
  cat <<'HELP'
Usage: ./cloudflare-deploy.sh [--skip-tests] [--dry-run]
Build Ringfall II and publish the Worker with all static assets to frwf2.ja1.io.
Set CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID in the environment for production.
  --skip-tests   Skip acceptance checks. Installation and build still run.
  --dry-run      Bundle the production Worker and assets without publishing.
HELP
}
skip=false
dry=false
for arg in "$@"; do
  case "$arg" in
    --skip-tests) skip=true ;;
    --dry-run) dry=true ;;
    -h|--help) usage; exit 0 ;;
    *) usage >&2; exit 2 ;;
  esac
done

if ! "$dry"; then
  : "${CLOUDFLARE_API_TOKEN:?Set the production Workers API token in your environment}"
  : "${CLOUDFLARE_ACCOUNT_ID:?Set the production Cloudflare account ID in your environment}"
fi
export CI=1 WRANGLER_SEND_METRICS=false CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV=false
unset WRANGLER_ENV CLOUDFLARE_ENV CLOUDFLARE_API_KEY CLOUDFLARE_EMAIL CLOUDFLARE_API_BASE_URL
node -e 'const [major,minor]=process.versions.node.split(".").map(Number);if(major<22||major===22&&minor<13)throw Error("Node 22.13 or later required")'

# Install hooks, the browser build and local fixtures do not need deploy credentials.
(
  unset CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID
  npm ci --include=dev --no-audit --no-fund
  if ! "$skip"; then
    npm run verify:art
    npm run verify:archive
    npm test
    npm run test:rooms
  fi
  npm run build
  for asset in dist/index.html dist/exhibition.html dist/assets dist/characters dist/kit dist/audio; do
    [[ -s "$asset" ]] || { echo "Missing build output $asset" >&2; exit 1; }
  done
)

# The root configuration owns production, including AI, cron, Durable Objects,
# custom domain, migrations and the dist asset binding. Never use env.local.
deploy=(./node_modules/.bin/wrangler deploy --config wrangler.jsonc --env "")
if "$dry"; then
  unset CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID
  exec "${deploy[@]}" --dry-run </dev/null
fi
log=$(mktemp)
trap 'rm -f -- "$log"' EXIT
"${deploy[@]}" </dev/null 2>&1 | tee "$log"
unset CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID
node tools/confirm-cloudflare.mjs "$log"
