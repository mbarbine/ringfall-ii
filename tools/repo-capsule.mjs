// tools/repo-capsule.mjs
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { mkdtemp, open, rm, stat, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: {
  revision: { type: 'string', default: 'HEAD' }, output: { type: 'string' },
}, strict: true });
if (!values.output?.endsWith('.tar.gz')) {
  throw Error('Usage: node tools/repo-capsule.mjs --output /path/source.git.tar.gz [--revision SHA]');
}
const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, ...args], {
  encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
}).trim();
const root = git(process.cwd(), 'rev-parse', '--show-toplevel');
const revision = git(root, 'rev-parse', '--verify', '--end-of-options', `${values.revision}^{commit}`);
const tree = git(root, 'rev-parse', `${revision}^{tree}`);
const objectFormat = git(root, 'rev-parse', '--show-object-format');
const output = resolve(values.output), receiptPath = `${output}.json`;
const staging = await mkdtemp(join(tmpdir(), 'frwf-capsule-'));
const repository = join(staging, '.git');
let archiveHandle, receiptHandle, archiveCreated = false, receiptCreated = false;
try {
  // A fresh local fetch isolates committed objects from dirty files, remotes and hooks.
  archiveHandle = await open(output, 'wx', 0o600); archiveCreated = true;
  receiptHandle = await open(receiptPath, 'wx', 0o600); receiptCreated = true;
  git(staging, 'init', '--bare', '--template=', `--object-format=${objectFormat}`, repository);
  git(repository, '-c', 'fetch.unpackLimit=1', 'fetch', '--depth=1', '--no-tags',
    '--no-recurse-submodules', '--no-write-fetch-head', '--no-auto-gc', root, `${revision}:refs/heads/snapshot`);
  git(repository, 'symbolic-ref', 'HEAD', 'refs/heads/snapshot');
  if (git(repository, 'rev-parse', 'HEAD') !== revision || git(repository, 'rev-parse', 'HEAD^{tree}') !== tree ||
      git(repository, 'rev-list', '--count', 'HEAD') !== '1') throw Error('Capsule identity/history mismatch');
  git(repository, 'fsck', '--full', '--no-dangling');
  const submodules = git(repository, 'ls-tree', '-r', '-z', 'HEAD').split('\0').filter(row => row.startsWith('160000 ')).map(row => {
    const tab = row.indexOf('\t');
    return { path: row.slice(tab + 1), commit: row.slice(0, tab).split(' ')[2] };
  });
  const shallow = git(repository, 'rev-parse', '--is-shallow-repository') === 'true';
  // Extract into an empty directory, then reset HEAD to materialize the exact tree.
  git(repository, 'config', '--local', 'core.bare', 'false');
  execFileSync('tar', ['-czf', '-', '-C', staging, '.git'], { stdio: ['ignore', archiveHandle.fd, 'inherit'] });
  await archiveHandle.close(); archiveHandle = undefined;
  const digest = createHash('sha256');
  for await (const chunk of createReadStream(output)) digest.update(chunk);
  const receipt = { schema: 1, kind: 'git-checkout-capsule', revision, tree, objectFormat,
    commits: 1, shallow, submodules, archive: { bytes: (await stat(output)).size, sha256: digest.digest('hex') },
    boundary: 'Full committed superproject objects at one revision; no earlier history, submodule contents, dependencies or qualification evidence generated.' };
  await receiptHandle.writeFile(JSON.stringify(receipt, null, 2) + '\n');
  await receiptHandle.close(); receiptHandle = undefined;
  console.log(JSON.stringify(receipt));
} catch (error) {
  if (archiveHandle) await archiveHandle.close().catch(() => {});
  if (receiptHandle) await receiptHandle.close().catch(() => {});
  if (archiveCreated) await unlink(output).catch(() => {});
  if (receiptCreated) await unlink(receiptPath).catch(() => {});
  throw error;
} finally {
  await rm(staging, { recursive: true, force: true });
}
