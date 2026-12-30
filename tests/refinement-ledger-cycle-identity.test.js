// tests/refinement-ledger-cycle-identity.test.js — Bind recovered SQLite rows to their canonical cycle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { RefinementLedger } from '../tools/refinement-ledger.mjs';
import { createCycle } from '../tools/refinement-schedule.mjs';
const hash = value => createHash('sha256').update(value).digest('hex');
function register(ledger, revision) {
  const report = {schema:1,revision:revision.repeat(40),promotionAuthorized:false,holdoutUsedForTuning:false};
  const datasetSha256 = hash('synthetic dataset');
  const schedule = createCycle({revision:report.revision,datasetSha256,scheduledAt:0});
  schedule.jobs.analysis.receipt = hash(JSON.stringify(report));
  return ledger.register({schema:1,report,datasetSha256,schedule,startedAt:0,finishedAt:0,promotionAuthorized:false});
}
function setup(t) {
  const ledger = new RefinementLedger(':memory:');
  t.after(() => ledger.close());
  return {ledger,a:register(ledger,'a'),b:register(ledger,'b')};
}
const raw = ledger => ({rows:ledger.db.prepare('SELECT id,state FROM cycles ORDER BY id').all(),clock:ledger.db.prepare('SELECT seen_at FROM baseline_clock WHERE id=1').get()});
const put = (ledger,id,state) => ledger.db.prepare('UPDATE cycles SET state=? WHERE id=?').run(JSON.stringify(state),id);
const identityError = /Invalid cycle identity/;
function passed(ledger,cycle,job,now) {
  assert.equal(ledger.settle(cycle,{id:job.id,token:job.token,now,outcome:'pass',receiptSha256:hash(job.id)}),true);
}
test('get rejects a recovered row containing another cycle', t => {
  const {ledger,a,b} = setup(t);
  put(ledger,a.id,b);
  const before = raw(ledger);
  assert.throws(() => ledger.get(a.id),identityError);
  assert.deepEqual(raw(ledger),before);
});
test('claim rejects duplicate payload identities before changing any row or clock', t => {
  const {ledger,a,b} = setup(t);
  put(ledger,a.id,b);
  const before = raw(ledger);
  assert.throws(() => ledger.claim(b.id,1),identityError);
  assert.deepEqual(raw(ledger),before);
});
test('settlement through an aliased row cannot overwrite a separate cycle', t => {
  const {ledger,a,b} = setup(t);
  const [job] = ledger.claim(b.id,1);
  put(ledger,a.id,ledger.get(b.id));
  const before = raw(ledger);
  assert.throws(() => passed(ledger,a.id,job,2),identityError);
  assert.deepEqual(raw(ledger),before);
});
test('get rejects a canonical row key with inconsistent revision, dataset or slot', t => {
  const {ledger,a} = setup(t);
  for (const change of [{revision:'c'.repeat(40)},{datasetSha256:hash('other')},{slot:1}]) {
    put(ledger,a.id,{...a,...change});
    assert.throws(() => ledger.get(a.id),identityError);
  }
});
test('clock migration rejects a mismatched recovered cycle rather than blessing its history', t => {
  const dir = mkdtempSync(join(tmpdir(),'frwf2-cycle-fixture-'));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  const path = join(dir,'cycles.sqlite');
  const ledger = new RefinementLedger(path);
  const a = register(ledger,'a'), b = register(ledger,'b');
  put(ledger,a.id,b);
  ledger.close();
  const db = new DatabaseSync(path);
  db.exec('DROP TABLE baseline_clock');
  db.close();
  assert.throws(() => { const reopened = new RefinementLedger(path); reopened.close(); },identityError);
  const readback = new DatabaseSync(path);
  try { assert.equal(readback.prepare("SELECT name FROM sqlite_master WHERE name='baseline_clock'").get(),undefined); }
  finally { readback.close(); }
});
test('valid canonical rows retain leases across reopen and manual evidence never authorizes promotion', t => {
  const dir = mkdtempSync(join(tmpdir(),'frwf2-cycle-fixture-'));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  const path = join(dir,'cycles.sqlite');
  let ledger = new RefinementLedger(path);
  const a = register(ledger,'a');
  const [job] = ledger.claim(a.id,1);
  ledger.close();
  ledger = new RefinementLedger(path);
  try {
    assert.equal(ledger.get(a.id).jobs[job.id].token,job.token);
    passed(ledger,a.id,job,2);
    const [next] = ledger.claim(a.id,3);
    passed(ledger,a.id,next,4);
    assert.equal(ledger.attest(a.id,{id:'candidate-holdout',receiptSha256:hash('holdout fixture')}),true);
    assert.equal(ledger.attest(a.id,{id:'review',receiptSha256:hash('review fixture')}),true);
    assert.equal(ledger.get(a.id).promotionAuthorized,false);
  } finally { ledger.close(); }
});
