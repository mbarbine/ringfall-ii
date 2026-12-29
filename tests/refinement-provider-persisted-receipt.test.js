// tests/refinement-provider-persisted-receipt.test.js — Verify stored receipt authenticity at reuse.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createHash, generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { providerCommandMessage } from '../tools/refinement-provider-dispatch.mjs';
import { createSyntheticExecutionLedger } from '../tools/refinement-provider-execution.mjs';
const provider='test-provider', coordinator=generateKeyPairSync('ed25519'), executor=generateKeyPairSync('ed25519');
function command(start, leaseUntil=2000){
  const job={plan:'c'.repeat(64),start,count:8,attempt:1,token:randomUUID(),leaseUntil};
  const key=createHash('sha256').update(JSON.stringify(['frwf2.proxy-provider.v1',job.plan,job.start,job.count,job.attempt,job.token,provider])).digest('hex');
  const payload={schema:1,kind:'frwf2.synthetic-provider-command',provider,revision:'a'.repeat(40),job,key,maxCostMicros:0};
  return {payload,signature:sign(null,providerCommandMessage(payload),coordinator.privateKey).toString('base64url')};
}
function fixture(t){
  const db=new DatabaseSync(':memory:');t.after(()=>db.close());let at=1000;
  const options={provider,commandPublicKey:coordinator.publicKey,receiptPrivateKey:executor.privateKey,maxInFlight:2,now:()=>at};
  const ledger=createSyntheticExecutionLedger(db,options);
  return {db,ledger,setTime:n=>{at=n;},reopen:()=>createSyntheticExecutionLedger(db,options)};
}
test('a receipt signed for another command cannot be returned by lookup, admit, or exclude',t=>{
  const f=fixture(t),a=command(0),b=command(8);f.ledger.admit(a);const other=f.ledger.admit(b).receipt;
  f.db.prepare('UPDATE synthetic_execution_job SET receipt=? WHERE key=?').run(JSON.stringify(other),a.payload.key);
  for(const method of ['lookup','admit','exclude'])assert.throws(()=>f.ledger[method](a),/Stored execution receipt invalid/);
  assert.equal(f.ledger.status().inFlight,2);
});
test('invalid stored JSON neither leaks its contents nor rolls back the admission cutoff',t=>{
  const f=fixture(t),a=command(0),b=command(8);f.ledger.admit(a);
  f.db.prepare('UPDATE synthetic_execution_job SET receipt=? WHERE key=?').run('"synthetic_private_marker',a.payload.key);
  f.setTime(2000);assert.throws(()=>f.ledger.admit(a),e=>e.message==='Stored execution receipt invalid');
  f.setTime(1500);assert.throws(()=>f.reopen().admit(b),/clock invalid or regressed/);
});
test('a valid signed receipt must also agree with the persisted outcome and actual cost',t=>{
  const f=fixture(t),a=command(0);f.ledger.admit(a);
  f.db.prepare('UPDATE synthetic_execution_job SET outcome=?,actual=? WHERE key=?').run('failed',0,a.payload.key);
  assert.throws(()=>f.ledger.lookup(a),/Stored execution receipt invalid/);
});
test('valid submitted, terminal and excluded receipts still round trip without new permits',t=>{
  const f=fixture(t),a=command(0),b=command(8),first=f.ledger.admit(a);
  assert.equal(first.execute,true);assert.deepEqual(f.ledger.lookup(a).receipt,first.receipt);
  const done=f.ledger.finish(a,first.permit,{outcome:'passed',actualMicros:0,artifactSha256:'b'.repeat(64)});
  assert.deepEqual(f.ledger.admit(a),done);
  const excluded=f.ledger.exclude(b);assert.deepEqual(f.ledger.admit(b),excluded);
});
