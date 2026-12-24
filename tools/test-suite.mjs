// tools/test-suite.mjs
import {spawnSync} from "node:child_process";
import {mkdirSync, rmdirSync, statSync} from "node:fs";

// The deploy wrapper owns this directory across npm ci and its nested npm test.
const lock = ".frwf-checkout.lock";
const pwaBuildTest = "tools/tests/pwa-build.test.mjs";
const nested = process.env.FRWF_DEPLOY_LOCK === "held";
if (!nested) {
  try {
    mkdirSync(lock);
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    console.error("Checkout busy. Wait for tests or deployment to finish. See docs/TESTING.md.");
    process.exit(1);
  }
}

function run(args) {
  const result = spawnSync(process.execPath, args, {stdio: "inherit"});
  if (result.error) throw result.error;
  return result.status ?? 1;
}

try {
  // The PWA build contract lives outside the root test glob but is mandatory.
  // Node's test discovery can otherwise ignore an absent explicit file.
  if (!statSync(pwaBuildTest).isFile()) throw Error(`Required PWA build test is not a regular file: ${pwaBuildTest}`);
  process.exitCode = run(["--test", "--test-concurrency=1", "tests/*.test.js", pwaBuildTest]) ||
    run([process.env.npm_execpath, "run", "test:card"]);
} finally {
  if (!nested) rmdirSync(lock);
}
