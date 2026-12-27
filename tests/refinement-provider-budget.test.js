// tests/refinement-provider-budget.test.js — Real SQLite, no remote calls or player data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createProviderBudget } from '../tools/refinement-provider-budget.mjs';
const policy = { ceilingMicros: 100, maxInFlight: 2, providers: ['local-provider','remote-provider'] };
const job = (start = 0, attempt = 1, plan = 'a'.repeat(64)) => ({plan,start,count:8,attempt,token:randomUUID()});
const receipt = 'b'.repeat(64);
function setup(t, options = policy) {
  const db = new DatabaseSync(':memory:'); t.after(()=>db.close());
  return createProviderBudget(db, options);
}
test('requires explicit bounded immutable policy and allowed provider',t=>{
  const db = new DatabaseSync(':memory:'); t.after(()=>db.close());
  assert.throws(()=>createProviderBudget(db),/policy/);
  assert.throws(()=>createProviderBudget(db,{...policy,providers:['x','x']}),/policy/);
  const b=createProviderBudget(db,policy);
  assert.throws(()=>createProviderBudget(db,{...policy,ceilingMicros:101}),/differs/);
  assert.throws(()=>b.reserve(job(),'unknown',1),/Invalid/);
  assert.throws(()=>b.reserve({...job(),start:1},'local-provider',1),/Invalid/);
});
test('reservation idempotency and immutable shard, cost and lease identity',t=>{
  const b=setup(t), j=job(), first=b.reserve(j,'local-provider',40);
  assert.equal(first.dispatch,true); assert.equal(b.reserve(j,'local-provider',40).dispatch,false);
  assert.throws(()=>b.reserve(j,'local-provider',41),/Conflicting/);
  assert.throws(()=>b.reserve(j,'remote-provider',40),/bound/);
  assert.throws(()=>b.reserve(job(),'local-provider',40),/Conflicting/);
  assert.equal(b.status().reservedMicros,40); assert.equal(b.status().inFlight,1);
});
test('global budget and concurrent capacity span independent plans',t=>{
  const b=setup(t); assert(b.reserve(job(),'local-provider',60).dispatch);
  assert.equal(b.reserve(job(8),'remote-provider',41).reason,'budget');
  assert(b.reserve(job(0,1,'c'.repeat(64)),'remote-provider',40).dispatch);
  assert.equal(b.reserve(job(16),'local-provider',0).reason,'capacity');
  assert.equal(b.status().remainingMicros,0);
});
test('unresolved provider outcome never releases a retry or a reservation',t=>{
  const b=setup(t), a=b.reserve(job(),'local-provider',60);
  assert.equal(b.submitted(a.key,receipt),true);assert.equal(b.submitted(a.key,receipt),false);
  assert.throws(()=>b.submitted(a.key,'c'.repeat(64)),/transition/);
  assert.equal(b.reserve(job(0,2),'remote-provider',1).reason,'prior-attempt-not-cleared');
  assert.throws(()=>b.settle(a.key,{outcome:'not-submitted',actualMicros:0,receiptSha256:receipt}),/transition/);
  assert.equal(b.status().reservedMicros,60);
});
test('verified failed attempt charges actual spend, releases only unused reserve, and permits the next attempt',t=>{
  const b=setup(t),a=b.reserve(job(),'local-provider',80);
  assert(b.settle(a.key,{outcome:'failed',actualMicros:30,receiptSha256:receipt}));
  assert(!b.settle(a.key,{outcome:'failed',actualMicros:30,receiptSha256:receipt}));
  assert.throws(()=>b.settle(a.key,{outcome:'failed',actualMicros:29,receiptSha256:receipt}),/Conflicting/);
  assert.equal(b.status().remainingMicros,70);
  assert.equal(b.reserve(job(0,3),'remote-provider',1).reason,'prior-attempt-not-cleared');
  const retry=b.reserve(job(0,2),'remote-provider',70);assert(retry.dispatch);
  assert(b.settle(retry.key,{outcome:'passed',actualMicros:65,receiptSha256:receipt}));
  assert.equal(b.reserve(job(0,3),'remote-provider',1).reason,'prior-attempt-not-cleared');
  assert.equal(b.status().spentMicros,95);
});
test('provider-reported overruns persist and halt new dispatch rather than being discarded',t=>{
  const b=setup(t), a=b.reserve(job(),'local-provider',10);
  assert(b.settle(a.key,{outcome:'failed',actualMicros:11,receiptSha256:receipt}));
  assert.equal(b.status().halted,true);assert.equal(b.status().spentMicros,11);
  assert.equal(b.reserve(job(8),'local-provider',0).reason,'budget');
});
test('shared file database persists reservations and capacity through independent handles and restart',t=>{
  const dir=mkdtempSync(join(tmpdir(),'frwf-provider-')); const path=join(dir,'guard.sqlite');
  let a=new DatabaseSync(path),b=new DatabaseSync(path);t.after(()=>{a.close();b.close();rmSync(dir,{recursive:true,force:true});});
  const first=createProviderBudget(a,policy),second=createProviderBudget(b,{...policy,providers:[...policy.providers].reverse()});
  const x=first.reserve(job(),'local-provider',40); assert(x.dispatch);
  assert(second.reserve(job(8),'remote-provider',60).dispatch);
  a.close();a=new DatabaseSync(path);const restarted=createProviderBudget(a,policy);
  assert.equal(restarted.status().reservedMicros,100);assert.equal(restarted.status().inFlight,2);
  assert(restarted.settle(x.key,{outcome:'failed',actualMicros:15,receiptSha256:receipt}));
  assert.equal(second.status().remainingMicros,25);
});
test('zero-cost policy is allowed only for explicit zero-cost reservations; proven no-call can clear an unsubmitted attempt',t=>{
  const b=setup(t,{...policy,ceilingMicros:0});
  assert.equal(b.reserve(job(),'local-provider',1).reason,'budget');
  const x=b.reserve(job(),'local-provider',0);assert(x.dispatch);
  assert.throws(()=>b.settle(x.key,{outcome:'not-submitted',actualMicros:1,receiptSha256:receipt}),/Invalid/);
  assert(b.settle(x.key,{outcome:'not-submitted',actualMicros:0,receiptSha256:receipt}));
  assert(b.reserve(job(0,2),'remote-provider',0).dispatch);
  assert.equal(b.status().promotionAuthorized,false);
});
