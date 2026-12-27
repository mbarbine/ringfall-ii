// tools/tests/repo-capsule.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, statSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../repo-capsule.mjs', import.meta.url));
function fixture(t) {
  const base = mkdtempSync(join(tmpdir(), 'frwf-capsule-test-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const cwd = join(base, 'source'); mkdirSync(cwd);
  const git = (...args) => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8' }).trim();
  git('init', '-q'); git('config', 'user.name', 'Capsule test'); git('config', 'user.email', 'capsule@example.invalid');
  writeFileSync(join(cwd, 'game.js'), 'old bytes\n'); git('add', '.'); git('commit', '-qm', 'first');
  const first = git('rev-parse', 'HEAD');
  const bytes = Buffer.from([0, 255, 10, 13, 42]);
  writeFileSync(join(cwd, 'game.js'), 'committed bytes\n'); writeFileSync(join(cwd, 'asset.glb'), bytes);
  mkdirSync(join(cwd, 'docs')); writeFileSync(join(cwd, 'docs', 'evidence.txt'), 'preserved');
  git('add', '.'); git('update-index', '--add', '--cacheinfo', `160000,${first},heritage`);
  git('commit', '-qm', 'second'); const revision = git('rev-parse', 'HEAD'), tree = git('rev-parse', 'HEAD^{tree}');
  git('remote', 'add', 'origin', 'https://example.invalid/private-source');
  writeFileSync(join(cwd, 'game.js'), 'dirty worktree'); writeFileSync(join(cwd, '.env'), 'untracked secret');
  const run = (output, pin = revision, source = cwd) => spawnSync(process.execPath,
    [script, '--revision', pin, '--output', output], { cwd: source, encoding: 'utf8' });
  return { base, cwd, git, first, revision, tree, bytes, run };
}
function restore(output, target) {
  mkdirSync(target);
  execFileSync('tar', ['-xzf', output, '-C', target]);
  const git = (...args) => execFileSync('git', ['-C', target, ...args], { encoding: 'utf8' }).trim();
  git('reset', '--hard', 'HEAD'); return git;
}
test('restores exact clean shallow checkout with binary assets, evidence and gitlink', t => {
  const f = fixture(t), output = join(f.base, 'source.git.tar.gz'), result = f.run(output);
  assert.equal(result.status, 0, result.stderr);
  const receipt = JSON.parse(readFileSync(`${output}.json`, 'utf8'));
  assert.equal(receipt.revision, f.revision); assert.equal(receipt.tree, f.tree);
  assert.equal(receipt.shallow, true); assert.equal(receipt.commits, 1);
  assert.equal(receipt.archive.sha256, createHash('sha256').update(readFileSync(output)).digest('hex'));
  assert.equal(receipt.archive.bytes, readFileSync(output).length);
  assert.deepEqual(receipt.submodules, [{ path: 'heritage', commit: f.first }]);
  // The capsule must remain usable after the source checkout disappears.
  rmSync(f.cwd, { recursive: true, force: true });
  const target = join(f.base, 'restored'), git = restore(output, target);
  assert.equal(git('rev-parse', 'HEAD'), f.revision); assert.equal(git('rev-parse', 'HEAD^{tree}'), f.tree);
  assert.equal(git('rev-list', '--count', 'HEAD'), '1'); assert.equal(git('rev-parse', '--is-shallow-repository'), 'true');
  assert.equal(git('status', '--porcelain=v1', '--untracked-files=all'), '');
  assert.equal(git('remote'), ''); assert.equal(existsSync(join(target, '.git', 'objects', 'info', 'alternates')), false);
  assert.equal(existsSync(join(target, '.env')), false);
  assert.equal(readFileSync(join(target, 'game.js'), 'utf8'), 'committed bytes\n');
  assert.deepEqual(readFileSync(join(target, 'asset.glb')), f.bytes);
  assert.equal(readFileSync(join(target, 'docs', 'evidence.txt'), 'utf8'), 'preserved');
  git('fsck', '--full', '--no-dangling');
});
test('pins an older commit instead of the current checkout', t => {
  const f = fixture(t), output = join(f.base, 'older.git.tar.gz'), result = f.run(output, f.first);
  assert.equal(result.status, 0, result.stderr);
  const target = join(f.base, 'older'), git = restore(output, target);
  assert.equal(git('rev-parse', 'HEAD'), f.first); assert.equal(git('rev-list', '--count', 'HEAD'), '1');
  assert.equal(readFileSync(join(target, 'game.js'), 'utf8'), 'old bytes\n');
  assert.equal(existsSync(join(target, 'asset.glb')), false);
});
test('repacks from a shallow source without access to the original repository', t => {
  const f = fixture(t), output = join(f.base, 'first.git.tar.gz'); assert.equal(f.run(output).status, 0);
  const restored = join(f.base, 'first'); restore(output, restored); rmSync(f.cwd, { recursive: true, force: true });
  const second = join(f.base, 'second.git.tar.gz'), result = f.run(second, f.revision, restored);
  assert.equal(result.status, 0, result.stderr);
  const git = restore(second, join(f.base, 'second')); assert.equal(git('rev-parse', 'HEAD'), f.revision);
  assert.equal(git('status', '--porcelain=v1'), '');
});
test('preserves existing outputs and leaves no partial files on invalid revision', t => {
  const f = fixture(t), output = join(f.base, 'existing.git.tar.gz'); writeFileSync(output, 'keep');
  assert.notEqual(f.run(output).status, 0); assert.equal(readFileSync(output, 'utf8'), 'keep');
  const other = join(f.base, 'receipt.git.tar.gz'); writeFileSync(`${other}.json`, 'keep receipt');
  assert.notEqual(f.run(other).status, 0); assert.equal(readFileSync(`${other}.json`, 'utf8'), 'keep receipt');
  assert.equal(existsSync(other), false);
  const bad = join(f.base, 'bad.git.tar.gz'); assert.notEqual(f.run(bad, 'does-not-exist').status, 0);
  assert.equal(existsSync(bad), false); assert.equal(existsSync(`${bad}.json`), false);
});

test('private source archive and receipt remain owner-only under a permissive umask', {skip: process.platform === 'win32'}, t => {
  const f = fixture(t), output = join(f.base, 'source.git.tar.gz');
  const previous = process.umask(0);
  let result;
  try { result = f.run(output); } finally { process.umask(previous); }
  assert.equal(result.status, 0, result.stderr);
  for (const path of [output, `${output}.json`]) {
    assert.equal(statSync(path).mode & 0o777, 0o600, path);
  }
});
