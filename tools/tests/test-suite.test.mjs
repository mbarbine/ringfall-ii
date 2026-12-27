// tools/tests/test-suite.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const runner = fileURLToPath(new URL('../test-suite.mjs', import.meta.url));
const toolTests = ['pwa-build', 'static-cache-policy', 'repo-snapshot', 'repo-capsule', 'test-suite'];
function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'frwf-test-runner-'));
  t.after(() => rmSync(cwd, {recursive:true,force:true}));
  mkdirSync(join(cwd, 'tools/tests'), {recursive:true});
  mkdirSync(join(cwd, 'tests'));
  writeFileSync(join(cwd, 'package.json'), '{"type":"module"}');
  const marker = name => `import {appendFileSync} from 'node:fs';\nappendFileSync('executed', ${JSON.stringify(name+'\n')});\n`;
  writeFileSync(join(cwd, 'tests/root.test.js'), marker('root'));
  for (const name of toolTests) writeFileSync(join(cwd, `tools/tests/${name}.test.mjs`), marker(name));
  writeFileSync(join(cwd, 'tests/build-observe.test.mjs'), marker('build-observe'));
  writeFileSync(join(cwd, 'npm.mjs'), marker('card'));
  const run = (env = {}) => {
    const clean = {...process.env, npm_execpath:join(cwd,'npm.mjs')};
    delete clean.FRWF_DEPLOY_LOCK;
    delete clean.NODE_TEST_CONTEXT;
    return spawnSync(process.execPath, [runner], {cwd,env:{...clean,...env},encoding:'utf8'});
  };
  const seen = () => existsSync(join(cwd,'executed')) ? readFileSync(join(cwd,'executed'),'utf8').trim().split('\n') : [];
  const locked = () => existsSync(join(cwd,'.frwf-checkout.lock'));
  return {cwd,run,seen,locked};
}
test('runs all mandatory tool suites before the fight card', t => {
  const f=fixture(t),r=f.run();
  assert.equal(r.status,0,r.stderr);
  assert.deepEqual(f.seen().sort(), ['root','card','build-observe',...toolTests].sort());
  assert.equal(f.seen().at(-1),'card');assert.equal(f.locked(),false);
});
for (const missing of ['repo-snapshot','repo-capsule','test-suite']) test(`refuses to qualify when ${missing} is absent`,t=>{
  const f=fixture(t);rmSync(join(f.cwd,`tools/tests/${missing}.test.mjs`));
  const r=f.run();assert.notEqual(r.status,0);assert.deepEqual(f.seen(),[]);assert.equal(f.locked(),false);
});
test('a failing source-transfer suite prevents the fight card and releases the owned lock',t=>{
  const f=fixture(t);writeFileSync(join(f.cwd,'tools/tests/repo-capsule.test.mjs'),"throw Error('capsule regression');\n");
  const r=f.run();assert.notEqual(r.status,0);assert(!f.seen().includes('card'));assert.equal(f.locked(),false);
});
test('a foreign checkout lock is preserved and no tests are run',t=>{
  const f=fixture(t);mkdirSync(join(f.cwd,'.frwf-checkout.lock'));
  assert.notEqual(f.run().status,0);assert.deepEqual(f.seen(),[]);assert.equal(f.locked(),true);
});
test('a nested test run preserves the deploy wrapper lock',t=>{
  const f=fixture(t);mkdirSync(join(f.cwd,'.frwf-checkout.lock'));
  assert.equal(f.run({FRWF_DEPLOY_LOCK:'held'}).status,0);assert.equal(f.locked(),true);
});

test('build-observer suite is mandatory and a failure prevents the fight card',t=>{
  const missing=fixture(t);rmSync(join(missing.cwd,'tests/build-observe.test.mjs'));
  assert.notEqual(missing.run().status,0);assert.deepEqual(missing.seen(),[]);assert.equal(missing.locked(),false);
  const failed=fixture(t);writeFileSync(join(failed.cwd,'tests/build-observe.test.mjs'),"throw Error('observer regression');\n");
  assert.notEqual(failed.run().status,0);assert(!failed.seen().includes('card'));assert.equal(failed.locked(),false);
});
