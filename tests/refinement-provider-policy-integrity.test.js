// tests/refinement-provider-policy-integrity.test.js — Preserve the persisted budget authority across recovery.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { createProviderBudget } from '../tools/refinement-provider-budget.mjs';
const policy = { ceilingMicros: 0, maxInFlight: 1, providers: ['local-provider'] };
const job = (start=0) => ({plan:'a'.repeat(64),start,count:8,attempt:1,token:randomUUID()});
const receipt = 'b'.repeat(64);
function setup(t) {
  const db = new DatabaseSync(':memory:'); t.after(()=>db.close());
  return {db,budget:createProviderBudget(db,policy)};
}
for (const terminal of [false,true]) {
  test(`missing policy must not be recreated over ${terminal?'terminal':'unresolved'} history`,t=>{
    const {db,budget}=setup(t),r=budget.reserve(job(),'local-provider',0);
    if(terminal)budget.settle(r.key,{outcome:'not-submitted',actualMicros:0,receiptSha256:receipt});
    const before=db.prepare('SELECT * FROM provider_budget_job').all();
    db.exec('DELETE FROM provider_budget_policy');
    assert.throws(()=>createProviderBudget(db,{...policy,ceilingMicros:100}),/policy/i);
    assert.throws(()=>createProviderBudget(db,policy),/policy/i);
    assert.deepEqual(db.prepare('SELECT * FROM provider_budget_job').all(),before);
    assert.equal(db.prepare('SELECT count(*) n FROM provider_budget_policy').get().n,0);
  });
}
test('existing handle rejects reservation and status after persisted policy is lost',t=>{
  const {db,budget}=setup(t);
  db.exec('DELETE FROM provider_budget_policy');
  assert.throws(()=>budget.reserve(job(),'local-provider',0),/policy/i);
  assert.throws(()=>budget.status(),/policy/i);
  assert.equal(db.prepare('SELECT count(*) n FROM provider_budget_job').get().n,0);
});
test('existing handle cannot mutate or recover a command under a changed policy',t=>{
  const {db,budget}=setup(t),j=job();
  const r=budget.reserveCommand(j,'local-provider',0,key=>({payload:{key}}));
  const before=db.prepare('SELECT * FROM provider_budget_job').all();
  db.prepare('UPDATE provider_budget_policy SET body=?').run(JSON.stringify({...policy,ceilingMicros:100}));
  assert.throws(()=>budget.commandForToken(j.token),/policy/i);
  assert.throws(()=>budget.submitted(r.key,receipt),/policy/i);
  assert.throws(()=>budget.settle(r.key,{outcome:'failed',actualMicros:0,receiptSha256:receipt}),/policy/i);
  assert.throws(()=>budget.reserve(j,'local-provider',0),/policy/i);
  assert.deepEqual(db.prepare('SELECT * FROM provider_budget_job').all(),before);
});
test('an enclosing transaction still supports valid reservations and rolls back independently',t=>{
  const {db,budget}=setup(t);
  db.exec('BEGIN IMMEDIATE');
  assert(budget.reserve(job(),'local-provider',0).dispatch);
  assert.equal(budget.status().inFlight,1);
  db.exec('ROLLBACK');
  assert.equal(budget.status().inFlight,0);
});
