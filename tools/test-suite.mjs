// tools/test-suite.mjs
import {spawnSync} from "node:child_process";
import {mkdirSync, rmdirSync, statSync} from "node:fs";

// The deploy wrapper owns this directory across npm ci and its nested npm test.
const lock = ".frwf-checkout.lock";
const requiredToolTests = [
  "tools/tests/pwa-build.test.mjs", "tools/tests/static-cache-policy.test.mjs",
  "tools/tests/repo-snapshot.test.mjs", "tools/tests/repo-capsule.test.mjs",
  "tools/tests/test-suite.test.mjs", "tests/build-observe.test.mjs",
];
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
  // Release and private source-transfer contracts outside the root glob are mandatory.
  // Node's test discovery can otherwise ignore an absent explicit file.
  for (const file of requiredToolTests) {
    if (!statSync(file).isFile()) throw Error(`Required build test is not a regular file: ${file}`);
  }
  process.exitCode = run(["--test", "--test-concurrency=1", "tests/*.test.js", ...requiredToolTests]) ||
    run([process.env.npm_execpath, "run", "test:card"]);
} finally {
  if (!nested) rmdirSync(lock);
}
