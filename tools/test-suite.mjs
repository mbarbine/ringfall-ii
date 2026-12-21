import {spawnSync} from "node:child_process";
import {mkdirSync, rmdirSync} from "node:fs";

// The deploy wrapper owns this directory across npm ci and its nested npm test.
const lock = ".frwf-checkout.lock";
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
  process.exitCode = run(["--test", "--test-concurrency=1", "tests/*.test.js"]) ||
    run([process.env.npm_execpath, "run", "test:card"]);
} finally {
  if (!nested) rmdirSync(lock);
}
