import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";

test("checkout lock excludes concurrent installs and tests and releases after failure", t => {
  const cwd = mkdtempSync(join(tmpdir(), "frwf-lock-"));
  t.after(() => rmSync(cwd, {recursive:true, force:true}));
  const lock = join(cwd, ".frwf-checkout.lock");
  const env = {...process.env};
  delete env.FRWF_DEPLOY_LOCK;
  delete env.NODE_TEST_CONTEXT;
  const run = (command, args, extra = {}) =>
    spawnSync(command, args, {cwd, env:{...env,...extra}, encoding:"utf8"});
  const suite = [join(process.cwd(), "tools/test-suite.mjs")];
  mkdirSync(join(cwd, "tests"));
  mkdirSync(join(cwd, "tools/tests"), {recursive:true});
  writeFileSync(join(cwd, "tools/tests/pwa-build.test.mjs"), '// Isolated runner fixture; no PWA acceptance is asserted.\n');
  writeFileSync(join(cwd, "tests/fail.test.js"), 'throw Error("fixture failure");');
  const failed = run(process.execPath, suite);
  assert.equal(failed.status, 1);
  assert.match(failed.stdout + failed.stderr, /fixture failure/);
  assert.equal(existsSync(lock), false);

  mkdirSync(lock);
  assert.match(run(process.execPath, suite).stderr, /Checkout busy/);
  const nested = run(process.execPath, suite, {FRWF_DEPLOY_LOCK:"held"});
  assert.match(nested.stdout + nested.stderr, /fixture failure/);
  assert.ok(existsSync(lock));
  if (process.platform !== "win32") {
    copyFileSync("cloudflare-deploy.sh", join(cwd, "cloudflare-deploy.sh"));
    const deploy = run("bash", ["cloudflare-deploy.sh", "--skip-tests", "--dry-run"],
      {CLOUDFLARE_ACCOUNT_ID:""});
    assert.equal(deploy.status, 1);
    assert.match(deploy.stderr, /Cannot lock checkout/);
    assert.ok(existsSync(lock));
  }
});
