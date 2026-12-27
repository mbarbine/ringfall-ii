// tools/repo-snapshot.mjs
import { createHash } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { createReadStream, createWriteStream } from 'node:fs';
import { open, stat, unlink, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: {
  revision: { type: 'string', default: 'HEAD' },
  profile: { type: 'string', default: 'engineering' },
  output: { type: 'string' },
}, strict: true });
if (!['engineering', 'full'].includes(values.profile) || !values.output?.endsWith('.tar.gz')) {
  throw Error('Usage: node tools/repo-snapshot.mjs --output /path/snapshot.tar.gz [--revision SHA] [--profile engineering|full]');
}
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
const root = git('rev-parse', '--show-toplevel').trim();
const revision = git('-C', root, 'rev-parse', '--verify', '--end-of-options', `${values.revision}^{commit}`).trim();
const tree = git('-C', root, 'rev-parse', `${revision}^{tree}`).trim();
const omitted = values.profile === 'engineering' ? ['docs/evidence/reviews', 'docs/evidence/rendered'] : [];
const entries = git('-C', root, 'ls-tree', '-r', '-l', '-z', revision).split('\0').filter(Boolean).map(record => {
  const separator = record.indexOf('\t');
  const [mode, type, blob, length] = record.slice(0, separator).trim().split(/\s+/);
  const path = record.slice(separator + 1);
  if (type === 'commit' && mode === '160000') return { path, mode, commit: blob };
  if (type !== 'blob' || !['100644', '100755'].includes(mode)) throw Error(`Unsupported Git entry: ${path}`);
  return { path, mode, blob, bytes: Number(length) };
});
const submodules = entries.filter(file => file.mode === '160000');
const files = entries.filter(file => file.mode !== '160000');
const included = files.filter(file => !omitted.some(path => file.path.startsWith(`${path}/`) || file.path === path));
const output = resolve(values.output), receiptPath = `${output}.json`;
const digest = createHash('sha256');
let archiveCreated = false, receiptCreated = false;
try {
  // Reserve both names before starting; never overwrite previous evidence.
  const reserved = await open(output, 'wx', 0o600); archiveCreated = true; await reserved.close();
  const receipt = await open(receiptPath, 'wx', 0o600); receiptCreated = true; await receipt.close();
  const child = spawn('git', ['-C', root, 'archive', '--format=tar.gz', revision, '--', '.',
    ...omitted.map(path => `:(top,exclude)${path}`)], { stdio: ['ignore', 'pipe', 'inherit'] });
  const exited = new Promise((ok, fail) => {
    child.once('error', fail);
    child.once('close', (code, signal) => code === 0 ? ok() : fail(Error(`git archive failed: ${code ?? signal}`)));
  });
  await Promise.all([pipeline(child.stdout, createWriteStream(output)), exited]);
  for await (const chunk of createReadStream(output)) digest.update(chunk);
  const result = { schema: 1, kind: 'source-snapshot', profile: values.profile, revision, tree,
    archive: { bytes: (await stat(output)).size, sha256: digest.digest('hex') }, omitted,
    trackedFiles: included.length, trackedBytes: included.reduce((total, file) => total + file.bytes, 0),
    excludedFiles: files.length - included.length, files: included, submodules,
    boundary: 'Git archive export, not a Git checkout or qualification receipt; Git export attributes apply. Dependencies and submodule contents are not bundled.' };
  await writeFile(receiptPath, JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify({ revision, tree, profile: result.profile, archive: result.archive,
    trackedFiles: result.trackedFiles, trackedBytes: result.trackedBytes, excludedFiles: result.excludedFiles, submodules, output, receipt: receiptPath }));
} catch (error) {
  // Clean up only files this execution successfully reserved.
  if (archiveCreated) await unlink(output).catch(() => {});
  if (receiptCreated) await unlink(receiptPath).catch(() => {});
  throw error;
}
