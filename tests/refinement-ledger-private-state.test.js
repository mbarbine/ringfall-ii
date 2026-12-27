// tests/refinement-ledger-private-state.test.js — Verify offline SQLite state boundaries without live data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RefinementLedger } from '../tools/refinement-ledger.mjs';
import { createCycle, claimJobs, settleJob } from '../tools/refinement-schedule.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const root = fileURLToPath(new URL('../', import.meta.url));
const openAndClose = file => { const ledger = new RefinementLedger(file); ledger.close(); };
const refuse = file => assert.throws(() => openAndClose(file), /Private.*ledger|Private.*SQLite/i);
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'frwf-ledger-private-'));
  t.after(() => rmSync(dir, {recursive:true, force:true}));
  return {dir, file:join(dir, 'jobs.sqlite')};
}
function register(ledger) {
  const revision='a'.repeat(40), report={schema:1,revision,holdoutUsedForTuning:false,promotionAuthorized:false};
  const schedule=createCycle({revision,datasetSha256:hash('synthetic aggregate'),scheduledAt:0});
  const [job]=claimJobs(schedule,0,['fixture-analysis']);
  assert(settleJob(schedule,{id:job.id,token:job.token,now:0,outcome:'pass',receiptSha256:hash(JSON.stringify(report))}));
  return ledger.register({schema:1,datasetSha256:schedule.datasetSha256,report,schedule,startedAt:0,finishedAt:0,promotionAuthorized:false});
}

test('private database persists the original lease across reopening', t => {
  const {file}=fixture(t);
  let ledger=new RefinementLedger(file);
  const cycle=register(ledger), [job]=ledger.claim(cycle.id,1);
  ledger.close();
  assert.equal(statSync(file).mode & 0o777,0o600);
  ledger=new RefinementLedger(file);
  try {
    assert.equal(ledger.get(cycle.id).jobs[job.id].token,job.token);
    assert(ledger.settle(cycle.id,{id:job.id,token:job.token,now:2,outcome:'pass',receiptSha256:hash('controlled result')}));
    assert.equal(ledger.get(cycle.id).promotionAuthorized,false);
  } finally { ledger.close(); }
});

test('in-memory ledger remains available for explicit controlled tests', () => {
  const ledger=new RefinementLedger(':memory:');
  try { assert.equal(register(ledger).jobs.analysis.status,'passed'); } finally { ledger.close(); }
});

test('existing world-readable database is rejected without chmod or mutation', t => {
  const {file}=fixture(t);openAndClose(file);chmodSync(file,0o644);
  const bytes=readFileSync(file);
  refuse(file);
  assert.equal(statSync(file).mode & 0o777,0o644);
  assert.deepEqual(readFileSync(file),bytes);
});

test('symlinked database cannot redirect writes or chmod to its target', t => {
  const {dir,file}=fixture(t);openAndClose(file);
  const alias=join(dir,'alias.sqlite');symlinkSync(file,alias);
  const bytes=readFileSync(file);refuse(alias);
  assert.deepEqual(readFileSync(file),bytes);
});

test('hardlinked database cannot share state with an unrelated pathname', t => {
  const {dir,file}=fixture(t);openAndClose(file);
  const alias=join(dir,'alias.sqlite');linkSync(file,alias);
  const bytes=readFileSync(file);refuse(alias);
  assert.equal(statSync(file).nlink,2);assert.deepEqual(readFileSync(file),bytes);
});

test('public parent directory is refused before database creation', t => {
  const {dir}=fixture(t);const publicDir=join(dir,'public');mkdirSync(publicDir,{mode:0o700});chmodSync(publicDir,0o755);
  const file=join(publicDir,'jobs.sqlite');refuse(file);assert.equal(existsSync(file),false);
});

test('checkout state is refused even when the caller passes a private external alias', t => {
  const {dir}=fixture(t);const inTree=mkdtempSync(join(root,'.ledger-fixture-'));
  t.after(()=>rmSync(inTree,{recursive:true,force:true}));
  const alias=join(dir,'alias');symlinkSync(inTree,alias,'dir');
  const file=join(alias,'jobs.sqlite');refuse(file);assert.equal(existsSync(join(inTree,'jobs.sqlite')),false);
});

test('unsafe pre-existing SQLite rollback, WAL and shared-memory sidecars are refused', t => {
  const {dir,file}=fixture(t);openAndClose(file);
  const target=join(dir,'unrelated');writeFileSync(target,'fixture sentinel',{mode:0o600});
  for (const suffix of ['-journal','-wal','-shm']) {
    const sidecar=file+suffix;symlinkSync(target,sidecar);
    try { refuse(file);assert.equal(readFileSync(target,'utf8'),'fixture sentinel'); }
    finally { rmSync(sidecar,{force:true}); }
  }
});

test('FIFO state fails promptly without waiting for another process', t => {
  const {file}=fixture(t);execFileSync('mkfifo',[file]);
  const entry=fileURLToPath(new URL('../tools/refinement-ledger.mjs',import.meta.url));
  const child=spawnSync(process.execPath,[entry,'--db',file,'--action','status','--cycle','fixture'],{encoding:'utf8',timeout:1500,killSignal:'SIGKILL'});
  assert.equal(child.error,undefined,child.error?.message);
  assert.notEqual(child.status,0);assert.match(child.stderr,/Private.*ledger|Private.*SQLite/i);
});

test('private external ancestor aliases preserve the same database identity', t => {
  const {dir}=fixture(t), state=join(dir,'state');mkdirSync(state,{mode:0o700});
  const alias=join(dir,'alias');symlinkSync(state,alias,'dir');
  const ledger=new RefinementLedger(join(alias,'jobs.sqlite'));
  const cycle=register(ledger);ledger.close();
  const reopened=new RefinementLedger(join(state,'jobs.sqlite'));
  try { assert.equal(reopened.get(cycle.id).jobs.analysis.status,'passed'); } finally { reopened.close(); }
});

test('owner-only WAL and shared-memory files allow legitimate concurrent SQLite recovery', t => {
  const {file}=fixture(t), first=new RefinementLedger(file);
  let second;
  try {
    assert.equal(first.db.prepare('PRAGMA journal_mode=WAL').get().journal_mode,'wal');
    const cycle=register(first), [job]=first.claim(cycle.id,1);
    for(const suffix of ['-wal','-shm'])assert.equal(statSync(file+suffix).mode&0o077,0);
    second=new RefinementLedger(file);
    assert.equal(second.get(cycle.id).jobs[job.id].token,job.token);
    assert(second.settle(cycle.id,{id:job.id,token:job.token,now:2,outcome:'pass',receiptSha256:hash('wal recovery')}));
    assert.equal(first.get(cycle.id).jobs[job.id].status,'passed');
  } finally { second?.close();first.close(); }
});
