// tests/refinement-provider-lease-collision.test.js — Persist the admission cutoff on authenticated lease collisions.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createHash, generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { providerCommandMessage } from '../tools/refinement-provider-dispatch.mjs';
import { createSyntheticExecutionLedger } from '../tools/refinement-provider-execution.mjs';

const coordinator=generateKeyPairSync('ed25519'), executor=generateKeyPairSync('ed25519');
const provider='test-provider';
function command(start,token=randomUUID(),leaseUntil=2000) {
  const job={plan:'c'.repeat(64),start,count:8,attempt:1,token,leaseUntil};
  const key=createHash('sha256').update(JSON.stringify(['frwf2.proxy-provider.v1',job.plan,job.start,job.count,job.attempt,job.token,provider])).digest('hex');
  const payload={schema:1,kind:'frwf2.synthetic-provider-command',provider,revision:'a'.repeat(40),job,key,maxCostMicros:0};
  return {payload,signature:sign(null,providerCommandMessage(payload),coordinator.privateKey).toString('base64url')};
}
function fixture(t) {
  const dir=mkdtempSync(join(tmpdir(),'frwf-lease-collision-')), path=join(dir,'state.sqlite');
  let db=new DatabaseSync(path), time=1000;
  t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
  const options={provider,commandPublicKey:coordinator.publicKey,receiptPrivateKey:executor.privateKey,maxInFlight:2,now:()=>time};
  return {ledger:createSyntheticExecutionLedger(db,options),setTime:value=>{time=value;},reopen:()=>{db.close();db=new DatabaseSync(path);return createSyntheticExecutionLedger(db,options);}};
}
for(const outcome of ['submitted','failed','not-submitted']) {
  test(`signed lease collision with ${outcome} cannot roll back admission clock`,t=>{
    const f=fixture(t), original=command(0), collision=command(8,original.payload.job.token,3000), unrelated=command(16);
    if(outcome==='not-submitted')f.ledger.exclude(original);
    else {const a=f.ledger.admit(original);assert(a.execute);if(outcome==='failed')f.ledger.finish(original,a.permit,{outcome:'failed',actualMicros:0});}
    const before=f.ledger.lookup(original);f.setTime(2000);
    assert.throws(()=>f.ledger.admit(collision));
    assert.equal(f.ledger.lookup(collision),null);
    f.setTime(1500);const reopened=f.reopen();
    assert.deepEqual(reopened.lookup(original),before);
    assert.throws(()=>reopened.admit(unrelated),/clock invalid or regressed/);
    f.setTime(2000);assert.equal(reopened.admit(unrelated).reason,'expired');
    assert.equal(reopened.status().promotionAuthorized,false);
  });
}
test('duplicate exact command remains idempotent and unique leases remain admissible',t=>{
  const f=fixture(t),a=command(0),b=command(8),first=f.ledger.admit(a);
  assert(first.execute);assert.deepEqual(f.ledger.admit(a),f.ledger.lookup(a));
  assert(f.ledger.admit(b).execute);assert.equal(f.ledger.status().inFlight,2);
});
test('unsigned lease substitution neither changes the cutoff nor creates a receipt',t=>{
  const f=fixture(t),a=command(0),b=command(8),collision=command(16,a.payload.job.token,3000);
  assert(f.ledger.admit(a).execute);f.setTime(2000);
  assert.throws(()=>f.ledger.admit({...collision,signature:b.signature}),/signature/);
  f.setTime(1500);assert(f.ledger.admit(b).execute);assert.equal(f.ledger.lookup(collision),null);
});
