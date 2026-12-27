// tools/tests/repo-snapshot.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, statSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../repo-snapshot.mjs', import.meta.url));
function fixture(t) {
  const base = mkdtempSync(join(tmpdir(), 'frwf-snapshot-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const cwd = join(base, 'repo'); mkdirSync(cwd);
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  git('init', '-q'); git('config', 'user.name', 'Snapshot test'); git('config', 'user.email', 'snapshot@example.invalid');
  const tracked = { 'src/game.js': 'export const game = 1;\n', 'public/model.glb': 'model bytes',
    'docs/evidence/rendered/frame.png': 'frame', 'docs/evidence/reviews/film.html': 'film',
    'docs/evidence/reviews-retained.json': '{}', 'docs/evidence/contract.json': '{}', 'docs/research/spec.json': '{}' };
  for (const [path, contents] of Object.entries(tracked)) { const file = join(cwd, path); mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, contents); }
  git('add', '.'); git('commit', '-qm', 'first'); const heritage = git('rev-parse', 'HEAD');
  git('update-index', '--add', '--cacheinfo', `160000,${heritage},heritage`);
  git('commit', '-qm', 'pin heritage'); const revision = git('rev-parse', 'HEAD');
  writeFileSync(join(cwd, 'src/game.js'), 'new worktree bytes'); writeFileSync(join(cwd, '.env'), 'not in Git');
  const run = (output, profile = 'engineering') => spawnSync(process.execPath, [script, '--revision', revision, '--profile', profile, '--output', output], { cwd, encoding: 'utf8' });
  return { base, cwd, git, revision, heritage, tracked, run };
}
for (const profile of ['engineering', 'full']) test(`${profile} exports pinned tracked bytes and records archive integrity`, t => {
  const f = fixture(t), output = join(f.base, 'source.tar.gz'), result = f.run(output, profile);
  assert.equal(result.status, 0, result.stderr);
  const receipt = JSON.parse(readFileSync(`${output}.json`, 'utf8'));
  const expected = Object.keys(f.tracked).filter(p => profile === 'full' || !/^docs\/evidence\/(rendered|reviews)\//.test(p)).sort();
  const actual = execFileSync('tar', ['-tzf', output], { encoding: 'utf8' }).trim().split('\n').filter(p => !p.endsWith('/')).sort();
  assert.deepEqual(actual, expected);
  assert.equal(receipt.revision, f.revision); assert.equal(receipt.tree, f.git('rev-parse', `${f.revision}^{tree}`));
  assert.equal(receipt.archive.sha256, createHash('sha256').update(readFileSync(output)).digest('hex'));
  assert.equal(receipt.archive.bytes, readFileSync(output).length);
  assert.equal(receipt.excludedFiles, Object.keys(f.tracked).length - expected.length);
  assert.deepEqual(receipt.submodules, [{ path: 'heritage', mode: '160000', commit: f.heritage }]);
  assert.deepEqual(receipt.files.map(x => x.path).sort(), expected);
  for (const item of receipt.files) {
    assert.equal(item.blob, f.git('rev-parse', `${f.revision}:${item.path}`));
    assert.equal(execFileSync('tar', ['-xOzf', output, item.path], { encoding: 'utf8' }), f.tracked[item.path]);
  }
});
test('existing archive or receipt is never overwritten', t => {
  const f = fixture(t), archive = join(f.base, 'existing.tar.gz');
  writeFileSync(archive, 'existing archive'); assert.notEqual(f.run(archive).status, 0);
  assert.equal(readFileSync(archive, 'utf8'), 'existing archive');
  const output = join(f.base, 'receipt.tar.gz'); writeFileSync(`${output}.json`, 'existing receipt');
  assert.notEqual(f.run(output).status, 0); assert.equal(readFileSync(`${output}.json`, 'utf8'), 'existing receipt');
  assert.throws(() => readFileSync(output), /ENOENT/);
});

test('private source archive and receipt remain owner-only under a permissive umask', {skip: process.platform === 'win32'}, t => {
  const f = fixture(t), output = join(f.base, 'source.tar.gz');
  const previous = process.umask(0);
  let result;
  try { result = f.run(output); } finally { process.umask(previous); }
  assert.equal(result.status, 0, result.stderr);
  for (const path of [output, `${output}.json`]) {
    assert.equal(statSync(path).mode & 0o777, 0o600, path);
  }
});
