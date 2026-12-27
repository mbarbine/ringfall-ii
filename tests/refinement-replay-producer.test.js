// tests/refinement-replay-producer.test.js — Independent keys, live status and managed expiry with controlled authority.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { produceLocalReplay, consentMessage, createReplayEvidenceStore } from '../tools/refinement-replay-producer.mjs';
import { verifyReplayObservation } from '../tools/refinement-replay-admission.mjs';
import { createReplayRecorder, REPLAY_RETENTION_MS } from '../src/replay-tape.js';
import * as telemetry from '../src/match-telemetry.js';
const revision = 'a'.repeat(40), time = 10000;
const options = { rules: 39, ids: ['chad', 'dale'], seed: 7, venue: 'dome', mode: 'singles', cpuPolicy: 'brain-v1', difficulty: 'normal', difficultyTable: 'cpu-diff-v1', format: 'standard' };
const outcome = { tick: 4, method: 'Pinfall', winner: 0 };
function bytes() {
  const a=authority(),m=a.createMatch(options),r=createReplayRecorder(options,m);
  for(let i=0;i<4;i++){const c=i===1?{act:'punch',pressId:1}:{};r.record(i,c);a.step(m,{0:c});}
  return Buffer.from(JSON.stringify(r.finish(m,{id:'analysis-fixture',now:time}))); 
}
function authority() {
  return { currentRules: 39,
    createMatch(options) { return { options, version: 39, tick: 0, serial: 0, phase: 'live', result: null, events: [], players: options.ids.map((id, slot) => ({ id, slot, x: slot, z: 0, hp: 100, stamina: 80 })) }; },
    step(m, c) { m.tick++; if (c[0].act) m.events.push({ n: ++m.serial, t: m.tick, type: 'throw', label: 'Observed beat', attacker: 0, defender: 1, move: 'jab', outcome: 'hit' }); if (m.tick === 4) {m.result = outcome;m.phase='result';} },
  };
}
const highlights = { HighlightDesk: class { rows = []; observe(tick, events, result) { for (const e of events) this.rows.push({ start: 0, tick: e.t, label: e.label }); if (result) this.rows.push({ start: 1, tick, label: result.method }); } }, makeHighlightClip(mark, end) { return { ...mark, end }; } };
const setup = () => ({ revision, authority: authority(), telemetry, highlights, now: () => time + 1 });
const consent = generateKeyPairSync('ed25519'), producer = generateKeyPairSync('ed25519');
const signed = (b, changes = {}, signingKey = consent.privateKey) => {
  const payload = {schema:1,scope:'local-replay-refinement',origin:'authenticated-local',revision,tapeSha256:createHash('sha256').update(b).digest('hex'),createdAt:time,expiresAt:time+REPLAY_RETENTION_MS,split:'holdout',consentId:'b'.repeat(64),humanSeats:[0],issuedAt:time,context:{input:'touch'},...changes};
  return {payload,signature:sign(null,consentMessage(payload),signingKey).toString('base64url')};
};
const opts = b => ({...setup(),receipt:signed(b),consentPublicKey:consent.publicKey,producerPrivateKey:producer.privateKey,consentStatus:async ()=>'active'});
const verification = {publicKey:producer.publicKey,revision,rules:39,tableVersion:'cpu-diff-v1',now:time+1};
test('independent consent authority, reconstruction and current status yield only minimized signed evidence',async()=>{
  const b=bytes(), calls=[], o=opts(b);o.consentStatus=async x=>{calls.push(x);return 'active';};
  const e=await produceLocalReplay(b,o), row=verifyReplayObservation(e,verification);
  assert.equal(calls.length,2);assert.deepEqual(calls[0],calls[1]);assert.equal(row.split,'holdout');assert.equal(row.record.fighters[0].stats.attempts.jab,1);
  assert(!JSON.stringify(e).includes('pressId'));assert(!JSON.stringify(e).includes(o.receipt.payload.consentId));assert.equal(e.payload.consentReceiptSha256,calls[0].receiptSha256);
});
test('tampered or self-issued consent, mismatched tape, split, seat and original retention fail closed',async()=>{
  const b=bytes();const bad=signed(b);bad.payload.split='development';
  for(const receipt of [bad,signed(b,{},producer.privateKey),signed(b,{tapeSha256:'c'.repeat(64)}),signed(b,{humanSeats:[0,1]}),signed(b,{expiresAt:time+REPLAY_RETENTION_MS+1}),signed(b,{context:{name:'secret'}})]) await assert.rejects(produceLocalReplay(b,{...opts(b),receipt}));
  await assert.rejects(produceLocalReplay(b,{...opts(b),producerPrivateKey:consent.privateKey}),/Separate/);
});
test('withdrawal, outage, expiry and mutation during async verification prevent stale or substituted evidence',async()=>{
  const b=bytes();let calls=0;await assert.rejects(produceLocalReplay(b,{...opts(b),consentStatus:async()=>++calls===1?'active':'withdrawn'}),/withdrawn/);
  await assert.rejects(produceLocalReplay(b,{...opts(b),consentStatus:async()=>{throw Error('offline');}}),/offline/);
  let clock=time+1;await assert.rejects(produceLocalReplay(b,{...opts(b),now:()=>clock,consentStatus:async()=>{clock=time+REPLAY_RETENTION_MS;return 'active';}}),/expired/);
  const copy=Buffer.from(b), o=opts(copy);o.consentStatus=async()=>{copy.fill(0);o.receipt.payload.split='development';return 'active';};
  const observed=verifyReplayObservation(await produceLocalReplay(copy,o),verification);assert.equal(observed.record.fighters[0].stats.attempts.jab,1);assert.equal(observed.split,'holdout');
});
test('managed SQLite store is idempotent, purges actual rows at original deadline, and persists its retention clock',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'frwf-evidence-')), path=join(dir,'evidence.sqlite');let db=new DatabaseSync(path);t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
  let store=createReplayEvidenceStore(db);const e=await produceLocalReplay(bytes(),opts(bytes()));
  assert.equal(store.put(e,verification),true);assert.equal(store.put(e,verification),false);assert.equal(store.list(time+REPLAY_RETENTION_MS-1).length,1);
  assert.equal(store.purge(time+REPLAY_RETENTION_MS),1);db.close();db=new DatabaseSync(path);store=createReplayEvidenceStore(db);
  assert.equal(db.prepare('SELECT count(*) AS n FROM replay_evidence').get().n,0);assert.equal(store.list(time+REPLAY_RETENTION_MS).length,0);
  assert.throws(()=>store.put(e,{...verification,now:time+REPLAY_RETENTION_MS}),/retention/);assert.throws(()=>store.put(e,verification),/regressed/);
  assert.equal(db.prepare('PRAGMA secure_delete').get().secure_delete,1);
});
test('trusted withdrawal deletes evidence and blocks re-admission, including withdrawal before ingestion',async t=>{
  const db=new DatabaseSync(':memory:');t.after(()=>db.close());const store=createReplayEvidenceStore(db),e=await produceLocalReplay(bytes(),opts(bytes()));
  assert.equal(store.put(e,verification),true);assert.equal(store.revoke(e.payload.consentReceiptSha256,time+REPLAY_RETENTION_MS,time+1),1);assert.equal(store.list(time+1).length,0);assert.throws(()=>store.put(e,verification),/revoked/);
  const b=bytes(), other=await produceLocalReplay(b,{...opts(b),receipt:signed(b,{consentId:'d'.repeat(64)})});
  assert.equal(store.revoke(other.payload.consentReceiptSha256,time+REPLAY_RETENTION_MS,time+1),0);assert.throws(()=>store.put(other,verification),/revoked/);
  store.purge(time+REPLAY_RETENTION_MS);assert.equal(db.prepare('SELECT count(*) AS n FROM replay_revocation').get().n,0);
});
