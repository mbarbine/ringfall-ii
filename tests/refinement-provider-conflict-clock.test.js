// tests/refinement-provider-conflict-clock.test.js — Authenticated conflicts must not rewind the durable admission cutoff.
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
const signed=payload=>({payload,signature:sign(null,providerCommandMessage(payload),coordinator.privateKey).toString('base64url')});
function command(start) {
  const job={plan:'c'.repeat(64),start,count:8,attempt:1,token:randomUUID(),leaseUntil:2000};
  const key=createHash('sha256').update(JSON.stringify(['frwf2.proxy-provider.v1',job.plan,job.start,job.count,job.attempt,job.token,provider])).digest('hex');
  return signed({schema:1,kind:'frwf2.synthetic-provider-command',provider,revision:'a'.repeat(40),job,key,maxCostMicros:0});
}
function fixture(t) {
  const dir=mkdtempSync(join(tmpdir(),'frwf-conflict-clock-')), path=join(dir,'state.sqlite');
  let db=new DatabaseSync(path), time=1000;
  t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
  const options={provider,commandPublicKey:coordinator.publicKey,receiptPrivateKey:executor.privateKey,maxInFlight:2,now:()=>time};
  return {ledger:createSyntheticExecutionLedger(db,options),setTime:value=>{time=value;},reopen:()=>{db.close();db=new DatabaseSync(path);return createSyntheticExecutionLedger(db,options);}};
}
const conflict=c=>signed({...c.payload,revision:'d'.repeat(40)});

for(const outcome of ['submitted','failed','not-submitted']) {
  test(`authenticated conflict against ${outcome} persists observed cutoff across restart`,t=>{
    const f=fixture(t),original=command(0),other=command(8);
    if(outcome==='not-submitted')f.ledger.exclude(original);
    else {const a=f.ledger.admit(original);assert(a.execute);if(outcome==='failed')f.ledger.finish(original,a.permit,{outcome:'failed',actualMicros:0});}
    const before=f.ledger.lookup(original);
    f.setTime(2000);
    assert.throws(()=>f.ledger.admit(conflict(original)),/Conflicting signed command/);
    f.setTime(1500);
    const reopened=f.reopen();
    assert.deepEqual(reopened.lookup(original),before);
    assert.throws(()=>reopened.admit(other),/clock invalid or regressed/);
    assert.equal(reopened.lookup(other),null);
    f.setTime(2000);
    assert.equal(reopened.admit(other).reason,'expired');
    assert.equal(reopened.status().promotionAuthorized,false);
  });
}

test('unauthenticated conflict cannot advance the clock or alter the existing receipt',t=>{
  const f=fixture(t),original=command(0),other=command(8),admitted=f.ledger.admit(original);
  assert(admitted.execute);f.setTime(2000);
  assert.throws(()=>f.ledger.admit({...original,payload:{...original.payload,revision:'d'.repeat(40)}}),/signature/);
  f.setTime(1500);assert(f.ledger.admit(other).execute);
  assert.deepEqual(f.ledger.lookup(original).receipt,admitted.receipt);
});

test('a conflict never creates another permit and original settlement remains available after cutoff',t=>{
  const f=fixture(t),original=command(0),a=f.ledger.admit(original);
  assert(a.execute);f.setTime(2000);
  assert.throws(()=>f.ledger.admit(conflict(original)),/Conflicting signed command/);
  assert.equal(f.ledger.status().inFlight,1);
  assert.equal(f.ledger.admit(original).permit,undefined);
  const terminal=f.ledger.finish(original,a.permit,{outcome:'failed',actualMicros:0});
  assert.equal(terminal.reason,'failed');assert.equal(f.ledger.status().inFlight,0);
  assert.deepEqual(f.ledger.lookup(original),terminal);
});
