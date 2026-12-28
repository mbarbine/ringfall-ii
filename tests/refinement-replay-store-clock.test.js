// tests/refinement-replay-store-clock.test.js — Retention observations survive rejected replay admissions.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createReplayEvidenceStore } from '../tools/refinement-replay-producer.mjs';
import { sealReplayObservation, REPLAY_EVIDENCE_TTL_MS as TTL } from '../tools/refinement-replay-admission.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const {privateKey,publicKey} = generateKeyPairSync('ed25519');
const revision = 'a'.repeat(40), rules = 39, tableVersion = 'cpu-diff-v1', start = 10000, later = start + TTL;
const verification = now => ({publicKey,revision,rules,tableVersion,now});
function envelope(label, createdAt = start, attempts = 1) {
  const tapeSha256 = hash(label);
  return sealReplayObservation({source:'player',consent:true,split:'development',sampleId:hash(revision+':'+tapeSha256),context:{},replayEvidence:{revision,tapeSha256,expiresAt:createdAt+TTL,origin:'reconstructed-local'},record:{schema:'frwf2.match-telemetry',v:1,rules,difficulty:'normal',difficultyTable:tableVersion,venue:'dome',mode:'singles',lengthTicks:200,result:{winner:0},fighters:[{slot:0,control:'human',stats:{attempts:{jab:attempts}}},{slot:1,control:'cpu',stats:{attempts:{kick:1}}}]}},{privateKey,allHumanSeats:true,consentReceiptSha256:hash('fixture-consent:'+label),issuedAt:createdAt});
}
function fixture(t) {
  const dir=mkdtempSync(join(tmpdir(),'frwf-store-clock-')), path=join(dir,'evidence.sqlite');
  let db=new DatabaseSync(path), store=createReplayEvidenceStore(db);
  t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
  const old=envelope('old');
  assert.equal(store.put(old,verification(start)),true);
  return {old,get db(){return db;},get store(){return store;},reopen(){db.close();db=new DatabaseSync(path);store=createReplayEvidenceStore(db);}};
}
function assertMaintenance(f, retained=0) {
  assert.equal(f.db.prepare('SELECT count(*) AS n FROM replay_evidence WHERE expires_at <= ?').get(later).n,0);
  assert.equal(f.db.prepare('SELECT count(*) AS n FROM replay_evidence').get().n,retained);
  f.reopen();
  assert.equal(f.db.prepare('SELECT seen_at FROM replay_clock WHERE id=1').get().seen_at,later);
  assert.throws(()=>f.store.list(later-1),/regressed/);
  assert.equal(f.store.list(later).length,retained);
}
test('expired input rejection still purges and persists the observed deadline',t=>{
  const f=fixture(t);
  assert.throws(()=>f.store.put(f.old,verification(later)),/retention/);
  assertMaintenance(f);
});
test('revoked current input rejection does not roll back unrelated expiry or tombstone cleanup',t=>{
  const f=fixture(t), fresh=envelope('revoked',start+1), expiredDigest=hash('expired-consent');
  f.store.revoke(fresh.payload.consentReceiptSha256,later+1,start+1);
  f.store.revoke(expiredDigest,later,start+1);
  assert.throws(()=>f.store.put(fresh,verification(later)),/revoked/);
  assertMaintenance(f);
  assert.equal(f.db.prepare('SELECT count(*) AS n FROM replay_revocation').get().n,1);
  assert.throws(()=>f.store.put(fresh,verification(later)),/revoked/);
});
test('conflicting signed input preserves existing live evidence and commits unrelated expiry',t=>{
  const f=fixture(t), fresh=envelope('live',start+1);
  f.store.put(fresh,verification(start+1));
  assert.throws(()=>f.store.put(envelope('live',start+1,2),verification(later)),/Conflicting/);
  assertMaintenance(f,1);
  assert.deepEqual(f.store.list(later)[0],fresh);
});
test('malformed signature rejection does not suppress retention maintenance',t=>{
  const f=fixture(t), bad=envelope('bad',start+1);
  bad.payload.observation.record.fighters[0].stats.attempts.jab++;
  assert.throws(()=>f.store.put(bad,verification(later)),/signature/);
  assertMaintenance(f);
});
test('successful and idempotent admission retain original deadlines',t=>{
  const f=fixture(t), fresh=envelope('valid',start+1);
  assert.equal(f.store.put(fresh,verification(later)),true);
  assert.equal(f.store.put(fresh,verification(later)),false);
  assertMaintenance(f,1);
  assert.equal(f.store.purge(later+1),1);
});
test('SQLite write failure rolls back transaction; no false admission or maintenance success',t=>{
  const f=fixture(t), fresh=envelope('write-error',start+1);
  f.db.exec("CREATE TRIGGER fail_insert BEFORE INSERT ON replay_evidence BEGIN SELECT RAISE(ABORT,'fixture write failure'); END");
  assert.throws(()=>f.store.put(fresh,verification(later)),/fixture write failure/);
  assert.equal(f.db.prepare('SELECT seen_at FROM replay_clock WHERE id=1').get().seen_at,start);
  assert.equal(f.db.prepare('SELECT count(*) AS n FROM replay_evidence').get().n,1);
  f.db.exec('DROP TRIGGER fail_insert');
  assert.equal(f.store.purge(later),1);
  assertMaintenance(f);
});
