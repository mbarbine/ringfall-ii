// tests/test-suite.test.js — Execute the real runner against isolated test fixtures.
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {dirname, join, resolve} from "node:path";
import {fileURLToPath} from "node:url";
import test from "node:test";

const runner = resolve(dirname(fileURLToPath(import.meta.url)), "../tools/test-suite.mjs");
const buildTest = "tools/tests/pwa-build.test.mjs";
const cases = [
  ["tests/unit.test.js", "unit"],
  ["tests/pwa.test.js", "pwa-client"],
  ["tests/pwa-worker.test.js", "pwa-worker"],
  ["tests/pwa-secondary.test.js", "pwa-secondary"],
  [buildTest, "pwa-build"],
  ["tools/tests/static-cache-policy.test.mjs", "static-cache-policy"],
  ["tools/tests/repo-snapshot.test.mjs", "repo-snapshot"],
  ["tools/tests/repo-capsule.test.mjs", "repo-capsule"],
  ["tools/tests/test-suite.test.mjs", "test-suite"],
  ["tests/build-observe.test.mjs", "build-observe"],
  ["tests/dockyard/episode.test.mjs", "dockyard-episode"],
  ["tests/dockyard/native.test.mjs", "dockyard-native"],
  ["tests/dockyard/response.test.mjs", "dockyard-response"],
  ["tests/dockyard/decision.test.mjs", "dockyard-decision"]
];

function fixture(t, {failBuild = false} = {}) {
  const cwd = mkdtempSync(join(tmpdir(), "frwf-suite-"));
  t.after(() => rmSync(cwd, {recursive:true, force:true}));
  writeFileSync(join(cwd, "package.json"), '{"type":"module"}\n');
  for (const [path, label] of cases) {
    mkdirSync(dirname(join(cwd, path)), {recursive:true});
    writeFileSync(join(cwd, path), [
      `// ${path} — Isolated execution marker, not gameplay evidence.`,
      'import test from "node:test";',
      'import {appendFileSync} from "node:fs";',
      `test(${JSON.stringify(label)}, () => {`,
      `  appendFileSync("executed.txt", ${JSON.stringify(label + "\n")});`,
      failBuild && path === buildTest ? '  throw Error("PWA build boundary fixture failed");' : "",
      "});"
    ].join("\n"));
  }
  // Other tool suites retain their own gates; adding this contract must not broaden the glob.
  writeFileSync(join(cwd, "tools/tests/unrelated.test.mjs"), 'throw Error("Unexpected tool suite execution");\n');
  const npm = join(cwd, "npm-fixture.cjs");
  writeFileSync(npm, [
    '// npm-fixture.cjs — Record the downstream stage without invoking npm.',
    'const {appendFileSync} = require("node:fs");',
    'if (process.argv.slice(2).join(" ") !== "run test:card") throw Error("Unexpected npm command");',
    'appendFileSync("executed.txt", "card\\n");'
  ].join("\n"));
  const env = {...process.env, npm_execpath:npm};
  delete env.FRWF_DEPLOY_LOCK;
  delete env.NODE_TEST_CONTEXT;
  return {
    cwd,
    run: () => spawnSync(process.execPath, [runner], {cwd, env, encoding:"utf8"}),
    executions: () => existsSync(join(cwd, "executed.txt"))
      ? readFileSync(join(cwd, "executed.txt"), "utf8").trim().split("\n") : [],
    locked: () => existsSync(join(cwd, ".frwf-checkout.lock"))
  };
}

test("mandatory suite runs each existing PWA component and the build boundary once", t => {
  const run = fixture(t);
  const result = run.run();
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.deepEqual(run.executions().slice().sort(), [...cases.map(([, label]) => label), "card"].sort());
  assert.equal(run.executions().at(-1), "card");
  assert.equal(run.locked(), false);
});

test("PWA build boundary failure stops the downstream stage and releases the checkout", t => {
  const run = fixture(t, {failBuild:true});
  const result = run.run();
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout + result.stderr, /PWA build boundary fixture failed/);
  assert.equal(run.executions().filter(label => label === "pwa-build").length, 1);
  assert.equal(run.executions().includes("card"), false);
  assert.equal(run.locked(), false);
});

test("an unavailable mandatory PWA build test cannot be silently skipped", t => {
  const run = fixture(t);
  rmSync(join(run.cwd, buildTest));
  const result = run.run();
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout + result.stderr, /pwa-build\.test\.mjs/);
  assert.equal(run.executions().includes("card"), false);
  assert.equal(run.locked(), false);
});
