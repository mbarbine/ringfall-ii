// tests/refinement-provider-execution.test.js — Durable signed admission, exclusion and settlement with real SQLite.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createHash, generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { Worker } from 'node:worker_threads';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createProviderBudget } from '../tools/refinement-provider-budget.mjs';
import { createSyntheticProviderDispatch, providerCommandMessage } from '../tools/refinement-provider-dispatch.mjs';
import { createSyntheticExecutionLedger } from '../tools/refinement-provider-execution.mjs';
const coordinator=generateKeyPairSync('ed25519'), provider=generateKeyPairSync('ed25519');
const revision='a'.repeat(40), artifact='b'.repeat(64);
const job=(start=0,attempt=1)=>({plan:'c'.repeat(64),start,count:Math.min(8,1380-start),attempt,token:randomUUID(),leaseUntil:2000});
function setup(t, {path=':memory:',maxInFlight=1}={}){
  const billingDb=new DatabaseSync(':memory:');let db=new DatabaseSync(path);t.after(()=>{db.close();billingDb.close();});
  let time=1000;
  const budget=createProviderBudget(billingDb,{ceilingMicros:100,maxInFlight:8,providers:['test-provider']});
  const dispatch=createSyntheticProviderDispatch({budget,provider:'test-provider',commandPrivateKey:coordinator.privateKey,receiptPublicKey:provider.publicKey,isCurrentClaim:()=>true,verifyArtifact:(_,sha)=>sha===artifact,allowPaid:true,now:()=>time});
  const options={provider:'test-provider',commandPublicKey:coordinator.publicKey,receiptPrivateKey:provider.privateKey,maxInFlight,now:()=>time};
  const make=(j=job(),cost=0)=>{const result=dispatch.prepare({job:j,revision,maxCostMicros:cost});assert(result.dispatch);return result.command;};
  return {options,budget,dispatch,make,db:()=>db,ledger:createSyntheticExecutionLedger(db,options),setTime:v=>{time=v;},reopen:()=>{db.close();db=new DatabaseSync(path);return createSyntheticExecutionLedger(db,options);}};
}
const resign=(c,changes)=>{const payload={...c.payload,...changes};return {payload,signature:sign(null,providerCommandMessage(payload),coordinator.privateKey).toString('base64url')};};
const nextAttempt=(c,attempt)=>{const job={...c.payload.job,attempt,token:randomUUID()}, key=createHash('sha256').update(JSON.stringify(['frwf2.proxy-provider.v1',job.plan,job.start,job.count,job.attempt,job.token,c.payload.provider])).digest('hex');return resign(c,{job,key});};
test('exact signed command grants one permit and interoperable submitted receipt',t=>{
  const f=setup(t),c=f.make(),a=f.ledger.admit(c),repeat=f.ledger.admit(c);
  assert(a.execute);assert(!repeat.execute);assert.equal(repeat.permit,undefined);assert.deepEqual(repeat.receipt,a.receipt);
  assert.equal(f.ledger.status().inFlight,1);assert(f.dispatch.reconcile(c,a.receipt).recorded);
  assert(!f.dispatch.reconcile(c,repeat.receipt).recorded);assert.deepEqual(f.ledger.lookup(c),repeat);
});
test('terminal signed result is independently reconciled and identical retries do not charge twice',t=>{
  const f=setup(t),c=f.make(),a=f.ledger.admit(c);f.dispatch.reconcile(c,a.receipt);
  f.setTime(3000);const result={outcome:'passed',actualMicros:0,artifactSha256:artifact};
  const terminal=f.ledger.finish(c,a.permit,result);assert.deepEqual(f.ledger.finish(c,a.permit,result),terminal);
  const r=f.dispatch.reconcile(c,terminal.receipt);assert(r.recorded&&r.artifactVerified&&!r.promotionAuthorized);
  assert(!f.dispatch.reconcile(c,terminal.receipt).recorded);assert(!f.ledger.admit(c).execute);assert.equal(f.ledger.status().inFlight,0);
  assert.throws(()=>f.ledger.finish(c,a.permit,{outcome:'failed',actualMicros:0}),/Conflicting/);
});
test('separate handles and a restart retain the original permit boundary and capacity',t=>{
  const dir=mkdtempSync(join(tmpdir(),'frwf-execution-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const path=join(dir,'state.sqlite'),f=setup(t,{path});const c=f.make(),a=f.ledger.admit(c);
  const db2=new DatabaseSync(path);t.after(()=>db2.close());const second=createSyntheticExecutionLedger(db2,f.options);
  assert(!second.admit(c).execute);const other=f.make(job(8));assert.equal(second.admit(other).reason,'capacity');
  const reopened=f.reopen();assert.deepEqual(reopened.lookup(c).receipt,a.receipt);assert(!reopened.admit(c).execute);
  assert.throws(()=>reopened.finish(c,randomUUID(),{outcome:'failed',actualMicros:0}),/not recognized/);
  assert.equal(reopened.finish(c,a.permit,{outcome:'failed',actualMicros:0}).reason,'failed');assert(second.admit(other).execute);
});
test('authenticated exclusion is irrevocable before execution and valid after expiry',t=>{
  const f=setup(t),c=f.make();f.setTime(2000);assert.equal(f.ledger.admit(c).reason,'expired');
  const excluded=f.ledger.exclude(c);assert.equal(excluded.reason,'not-submitted');assert.deepEqual(f.ledger.exclude(c),excluded);
  assert(f.dispatch.reconcile(c,excluded.receipt).recorded);assert.equal(f.ledger.admit(c).reason,'not-submitted');
  assert.throws(()=>f.ledger.finish(c,randomUUID(),{outcome:'failed',actualMicros:0}),/not recognized/);
});
test('exclusion cannot erase an admitted or finished execution',t=>{
  const f=setup(t),c=f.make(),a=f.ledger.admit(c);assert.equal(f.ledger.exclude(c).reason,'submitted');
  const result=f.ledger.finish(c,a.permit,{outcome:'failed',actualMicros:0});assert.deepEqual(f.ledger.exclude(c),result);
});
test('paid commands are denied; unexpected real billing persists and halts all new zero-cost admissions',t=>{
  const f=setup(t),paid=f.make(job(8),1);assert.equal(f.ledger.admit(paid).reason,'paid-disabled');assert.equal(f.ledger.lookup(paid),null);
  const c=f.make(),a=f.ledger.admit(c),terminal=f.ledger.finish(c,a.permit,{outcome:'failed',actualMicros:1});
  assert(f.dispatch.reconcile(c,terminal.receipt).recorded);assert(f.ledger.status().halted);assert(f.budget.status().halted);
  assert.equal(f.ledger.admit(paid).reason,'paid-disabled');assert(!f.ledger.admit(c).execute);
  const other=resign(paid,{maxCostMicros:0});assert.equal(f.ledger.admit(other).reason,'cost-overrun');
});
test('tampered signatures and signed identity conflicts cannot create or alter a permit',t=>{
  const f=setup(t),c=f.make();assert.throws(()=>f.ledger.admit({...c,payload:{...c.payload,revision:'d'.repeat(40)}}),/signature/);
  const a=f.ledger.admit(c);assert(a.execute);const changed=resign(c,{revision:'d'.repeat(40)});
  assert.throws(()=>f.ledger.admit(changed),/Conflicting/);assert.throws(()=>f.ledger.exclude(changed),/Conflicting/);
  assert.deepEqual(f.ledger.lookup(c).receipt,a.receipt);
});
test('clock rollback across a denied expired admission cannot restore an execution permit',t=>{
  const f=setup(t),c=f.make();f.setTime(2000);assert.equal(f.ledger.admit(c).reason,'expired');f.setTime(1000);
  assert.throws(()=>f.ledger.admit(c),/regressed/);assert.equal(f.ledger.lookup(c),null);
});
test('immutable keys and capacity policy cannot be silently changed on the same database',t=>{
  const f=setup(t);assert.throws(()=>createSyntheticExecutionLedger(f.db(),{...f.options,maxInFlight:2}),/differs/);
  assert.throws(()=>createSyntheticExecutionLedger(f.db(),{...f.options,receiptPrivateKey:coordinator.privateKey}),/Separate/);
  assert.throws(()=>createSyntheticExecutionLedger(f.db(),{...f.options,commandPublicKey:generateKeyPairSync('ed25519').publicKey}),/differs/);
});
test('local retry follows a failed attempt but cannot supersede an unresolved or passed attempt',t=>{
  const f=setup(t),c=f.make(),a=f.ledger.admit(c);f.dispatch.reconcile(c,a.receipt);
  assert.equal(f.ledger.admit(nextAttempt(c,2)).reason,'prior-attempt-not-cleared');
  assert.throws(()=>f.ledger.exclude(nextAttempt(c,2)),/Conflicting shard/);
  const first=f.ledger.finish(c,a.permit,{outcome:'failed',actualMicros:0});f.dispatch.reconcile(c,first.receipt);
  const next=f.make(job(0,2)),b=f.ledger.admit(next);assert(b.execute);
  const terminal=f.ledger.finish(next,b.permit,{outcome:'passed',actualMicros:0,artifactSha256:artifact});f.dispatch.reconcile(next,terminal.receipt);
  assert(!f.ledger.admit(next).execute);assert.equal(f.ledger.admit(c).reason,'failed');
  assert.equal(f.ledger.admit(nextAttempt(next,3)).reason,'prior-attempt-not-cleared');
});
test('simultaneous worker deliveries using independent SQLite connections issue exactly one permit',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'frwf-execution-race-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const path=join(dir,'state.sqlite'),f=setup(t,{path}),command=f.make();
  const barrier=new Int32Array(new SharedArrayBuffer(4)), workers=[];
  t.after(async()=>{await Promise.all(workers.map(worker=>worker.terminate()));});
  const source=`const {parentPort,workerData}=require('node:worker_threads');
  (async()=>{const {DatabaseSync}=require('node:sqlite');const {createSyntheticExecutionLedger}=await import(workerData.url);
    const db=new DatabaseSync(workerData.path);try{const ledger=createSyntheticExecutionLedger(db,{...workerData.policy,now:()=>1000});
    const barrier=new Int32Array(workerData.barrier);parentPort.postMessage({ready:true});
    if(Atomics.wait(barrier,0,0,5000)==='timed-out')throw Error('race barrier timeout');
    parentPort.postMessage({result:ledger.admit(workerData.command)});}finally{db.close();}})().catch(error=>{throw error;});`;
  const policy={provider:'test-provider',commandPublicKey:coordinator.publicKey.export({type:'spki',format:'pem'}),receiptPrivateKey:provider.privateKey.export({type:'pkcs8',format:'pem'}),maxInFlight:1};
  let ready=0;
  const tasks=Array.from({length:2},()=>new Promise((resolve,reject)=>{
    const worker=new Worker(source,{eval:true,workerData:{url:new URL('../tools/refinement-provider-execution.mjs',import.meta.url).href,path,command,policy,barrier:barrier.buffer}});workers.push(worker);
    worker.on('message',message=>{if(message.ready&&++ready===2){Atomics.store(barrier,0,1);Atomics.notify(barrier,0);}if(message.result)resolve(message.result);});
    worker.on('error',reject);worker.on('exit',code=>{if(code!==0)reject(Error('worker exited '+code));});
  }));
  const results=await Promise.all(tasks);assert.equal(results.filter(r=>r.execute).length,1);
  assert.deepEqual(results[0].receipt,results[1].receipt);assert.equal(f.ledger.status().inFlight,1);
});
