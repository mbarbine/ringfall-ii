// tests/refinement-replay-list-retention.test.js — Retention cutoff survives corrupt evidence decoding.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createReplayEvidenceStore } from '../tools/refinement-replay-producer.mjs';

const cutoff = 12 * 60 * 60 * 1000 + 10000;
const secret = 'synthetic_private_marker';
function seed(db, id, expires, envelope = '{}') {
  db.prepare('INSERT INTO replay_evidence VALUES(?,?,?,?)').run(id, 'a'.repeat(64), expires, envelope);
}
function counts(db) {
  return {
    rows: db.prepare('SELECT id FROM replay_evidence ORDER BY id').all().map(row=>row.id),
    revocations: db.prepare('SELECT count(*) AS n FROM replay_revocation').get().n,
    seen: db.prepare('SELECT seen_at FROM replay_clock WHERE id=1').get().seen_at,
  };
}

test('valid list preserves deterministic order and exact cutoff', t=>{
  const db = new DatabaseSync(':memory:'); t.after(()=>db.close());
  const store = createReplayEvidenceStore(db);
  seed(db,'expired',cutoff,'{"expired":true}');
  seed(db,'b',cutoff+1,'{"id":"b"}'); seed(db,'a',cutoff+1,'{"id":"a"}');
  assert.deepEqual(store.list(cutoff),[{id:'a'},{id:'b'}]);
  assert.deepEqual(counts(db),{rows:['a','b'],revocations:0,seen:cutoff});
  assert.deepEqual(store.list(cutoff+1),[]);
});

test('corrupt surviving JSON fails the list but cannot roll back expired rows, tombstones or clock across reopen', t=>{
  const dir=mkdtempSync(join(tmpdir(),'frwf-list-cutoff-')), path=join(dir,'evidence.sqlite');
  let db=new DatabaseSync(path); t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
  let store=createReplayEvidenceStore(db);
  seed(db,'expired',cutoff,'{"expired":true}'); seed(db,'good',cutoff+10,'{"valid":true}');
  seed(db,'malformed',cutoff+10,secret);
  db.prepare('INSERT INTO replay_revocation VALUES(?,?)').run('b'.repeat(64),cutoff);
  assert.throws(()=>store.list(cutoff));
  db.close(); db=new DatabaseSync(path); store=createReplayEvidenceStore(db);
  assert.deepEqual(counts(db),{rows:['good','malformed'],revocations:0,seen:cutoff});
  assert.throws(()=>store.list(cutoff-1),/clock regressed/);
  assert.deepEqual(store.list(cutoff+10),[]);
});

test('malformed stored data fails closed without leaking envelope bytes or returning partial results', t=>{
  const db = new DatabaseSync(':memory:'); t.after(()=>db.close());
  const store = createReplayEvidenceStore(db);
  seed(db,'a',cutoff+1,'{"valid":true}'); seed(db,'b',cutoff+1,secret);
  assert.throws(()=>store.list(cutoff), error=>{
    assert.equal(error.message,'Stored replay evidence is malformed');
    assert(!String(error).includes(secret)); return true;
  });
});

test('genuine SQLite deletion failure still rolls back clock and retention transaction', t=>{
  const db = new DatabaseSync(':memory:'); t.after(()=>db.close());
  const store = createReplayEvidenceStore(db); seed(db,'expired',cutoff);
  db.exec("CREATE TRIGGER fail_purge BEFORE DELETE ON replay_evidence BEGIN SELECT RAISE(ABORT,'synthetic database failure'); END;");
  assert.throws(()=>store.list(cutoff),/synthetic database failure/);
  assert.deepEqual(counts(db),{rows:['expired'],revocations:0,seen:0});
  db.exec('DROP TRIGGER fail_purge');
  assert.deepEqual(store.list(cutoff),[]);
  assert.deepEqual(counts(db),{rows:[],revocations:0,seen:cutoff});
});
