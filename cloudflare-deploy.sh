#!/usr/bin/env bash
# cloudflare-deploy.sh
set +x
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"

usage() {
  cat <<'HELP'
Usage: ./cloudflare-deploy.sh [--fast | --skip-tests] [--dry-run]
Build Ringfall II and publish the Worker with all static assets to frwf2.ja1.io.
Authentication uses Wrangler's stored login (run `wrangler login` once) or a
scoped CLOUDFLARE_API_TOKEN supplied by the hosted build environment. This
script embeds no credentials.
  --fast         Build and deploy only: full build and full deploy of the
                 entire game; acceptance checks are skipped, and post-deploy
                 confirmation verifies the live release metadata and every
                 entry module and both entry documents against local SHA256
                 digests via workers.dev. Run acceptance checks locally first.
  --skip-tests   Skip acceptance checks. Installation and build still run.
  --dry-run      Bundle the production Worker and assets without publishing.
HELP
}
# Emit fixed stage names and exit codes, never command arguments or credentials.
stage_passed() { printf 'FRWF_DEPLOY_STAGE stage=%s status=passed\n' "$1"; }
stage_failed() { printf 'FRWF_DEPLOY_FAILURE stage=%s exit=%s\n' "$1" "$2" >&2; }
run_stage() {
  local stage=$1 status
  shift
  printf 'FRWF_DEPLOY_STAGE stage=%s status=started\n' "$stage"
  if "$@"; then
    stage_passed "$stage"
  else
    status=$?
    stage_failed "$stage" "$status"
    return "$status"
  fi
}

checks=full
dry=false
for arg in "$@"; do
  case "$arg" in
    --fast|--skip-tests)
      if [[ "$checks" != full && "$checks" != "${arg#--}" ]]; then
        echo "Choose either --fast or --skip-tests." >&2
        exit 2
      fi
      checks=${arg#--} ;;
    --dry-run) dry=true ;;
    -h|--help) usage; exit 0 ;;
    *) usage >&2; exit 2 ;;
  esac
done

# Wrangler supports stored login for local use or a scoped API token supplied
# by hosted builds. Keep deploy credentials away from install and build hooks.
# Only the account is pinned, so a stray CLOUDFLARE_ACCOUNT_ID cannot redirect
# the deploy; a conflicting preset value is refused rather than overridden.
PH3AR_ACCOUNT_ID="f1ac50e4b31352abecc790ae1cde443a"
if [[ -n "${CLOUDFLARE_ACCOUNT_ID:-}" && "$CLOUDFLARE_ACCOUNT_ID" != "$PH3AR_ACCOUNT_ID" ]]; then
  echo "ERROR: CLOUDFLARE_ACCOUNT_ID points at a different account; unset it before deploying." >&2
  exit 1
fi
export CLOUDFLARE_ACCOUNT_ID="$PH3AR_ACCOUNT_ID"
export CI=1 WRANGLER_SEND_METRICS=false CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV=false
unset WRANGLER_ENV CLOUDFLARE_ENV CLOUDFLARE_API_KEY CLOUDFLARE_EMAIL CLOUDFLARE_API_BASE_URL
run_stage runtime node -e 'const [major,minor]=process.versions.node.split(".").map(Number);if(major<22||major===22&&minor<19)throw Error("Node 22.19 or later required")'

# npm ci replaces node_modules, including Three.js used late in the test suite.
printf 'FRWF_DEPLOY_STAGE stage=lock status=started\n'
if mkdir .frwf-checkout.lock; then
  stage_passed lock
else
  status=$?
  echo "Cannot lock checkout. Wait for tests or deployment to finish. See docs/TESTING.md." >&2
  stage_failed lock "$status"
  exit "$status"
fi
trap 'rmdir .frwf-checkout.lock' EXIT

# Install hooks, the browser build and local fixtures do not need deploy credentials.
(
  unset CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID
  run_stage install npm ci --include=dev --no-audit --no-fund
  if [[ "$checks" == full ]]; then
    echo "Acceptance checks: full"
    run_stage art npm run verify:art
    run_stage archive npm run verify:archive
    FRWF_DEPLOY_LOCK=held run_stage acceptance npm test
  else
    echo "Acceptance checks: skipped ($checks; run locally before deployment)."
  fi
  run_stage build npm run build
  if [[ "$checks" == full ]]; then
    # test:rooms includes its own build when run standalone.
    run_stage rooms node tests/rooms.integration.mjs
  fi
  printf 'FRWF_DEPLOY_STAGE stage=assets status=started\n'
  for asset in dist/index.html dist/exhibition.html dist/sw.js dist/pwa-assets.json \
    dist/manifest.webmanifest dist/offline.html dist/assets dist/characters dist/portraits dist/kit dist/audio; do
    [[ -s "$asset" ]] || { echo "Missing build output $asset" >&2; stage_failed assets 1; exit 1; }
  done
  stage_passed assets
  run_stage inventory node --input-type=module -e '
    import {readDeploymentAssets} from "./tools/release-evidence.mjs";
    const manifest=await readDeploymentAssets("dist","public");
    console.log("Build inventory ready for "+manifest.files.size+" static files.");
  '
)

# The root configuration owns production, including AI, cron, Durable Objects,
# custom domain, migrations and the dist asset binding. Never use env.local.
deploy=(./node_modules/.bin/wrangler deploy --config wrangler.jsonc --env "")
if "$dry"; then
  unset CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID
  run_stage bundle "${deploy[@]}" --dry-run </dev/null
  exit 0
fi
if log=$(mktemp); then
  stage_passed log-setup
else
  status=$?
  stage_failed log-setup "$status"
  exit "$status"
fi
trap 'rm -f -- "$log"; rmdir .frwf-checkout.lock' EXIT
printf 'FRWF_DEPLOY_STAGE stage=upload status=started\n'
if "${deploy[@]}" </dev/null 2>&1 | tee "$log"; then
  stage_passed upload
  stage_passed log-write
else
  # Capture both pipeline statuses before any other command overwrites them.
  pipeline_status=("${PIPESTATUS[@]}")
  upload_status=${pipeline_status[0]}
  log_status=${pipeline_status[1]}
  if (( upload_status == 0 )); then
    stage_passed upload
  else
    stage_failed upload "$upload_status"
  fi
  if (( log_status == 0 )); then
    stage_passed log-write
  else
    stage_failed log-write "$log_status"
  fi
  # Never confirm with an incomplete log, and retain Wrangler's error if both fail.
  if (( upload_status != 0 )); then exit "$upload_status"; fi
  exit "$log_status"
fi
unset CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID
run_stage confirm node tools/confirm-cloudflare.mjs "$log" "$checks"
