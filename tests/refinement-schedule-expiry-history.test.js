// tests/refinement-schedule-expiry-history.test.js — Preserve recovered attempt evidence during maintenance.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCycle, claimJobs, expireLeases, settleJob } from '../tools/refinement-schedule.mjs';

const cycle=()=>createCycle({revision:'a'.repeat(40),datasetSha256:'c'.repeat(64),scheduledAt:0});
const recover=(change)=>{
  const state=cycle(),[lease]=claimJobs(state,100,['original']);
  change(state.jobs.analysis);
  return {state:JSON.parse(JSON.stringify(state)),lease};
};
function reject(change){
  const {state,lease}=recover(change),before=structuredClone(state);
  assert.throws(()=>expireLeases(state,lease.leaseUntil),/Invalid running lease history/);
  assert.deepEqual(state,before);
  assert.throws(()=>claimJobs(state,lease.leaseUntil,['new']),/Invalid running lease history/);
  assert.deepEqual(state,before);
}

test('expiry cannot overwrite a finalized receipt or outcome',()=>{
  for(const change of [h=>{h.outcome='pass';},h=>{h.receipt='d'.repeat(64);},h=>{h.endedAt=100;}])reject(j=>change(j.history[0]));
});
test('expiry refuses mismatched attempt identity or missing history',()=>{
  for(const change of [j=>{j.history=[];},j=>{j.attempts=2;},j=>{j.history[0].attempt=2;},j=>{j.history[0].token='other';}])reject(change);
});
test('maintenance rejects invalid or rewritten original deadlines',()=>{
  for(const change of [j=>{j.leaseUntil=null;},j=>{j.leaseUntil='1800100';},j=>{j.history[0].leaseUntil++;},j=>{j.leaseUntil--;j.history[0].leaseUntil--;}])reject(change);
});
test('all running records are validated before any expiration mutation',()=>{
  const {state,lease}=recover(()=>{});
  const other=state.jobs['baseline-balance'];
  Object.assign(other,{status:'running',attempts:1,token:'other',leaseUntil:lease.leaseUntil,history:[]});
  const before=structuredClone(state);
  assert.throws(()=>expireLeases(state,lease.leaseUntil),/Invalid running lease history/);
  assert.deepEqual(state,before);
});
test('consistent recovered leases expire at their original deadline and retain retry history',()=>{
  const {state,lease}=recover(()=>{});
  expireLeases(state,lease.leaseUntil-1);
  assert.equal(state.jobs.analysis.status,'running');
  expireLeases(state,lease.leaseUntil);
  const j=state.jobs.analysis,previous=structuredClone(j.history[0]);
  assert.equal(previous.outcome,'expired');assert.equal(previous.endedAt,lease.leaseUntil);
  const [retry]=claimJobs(state,j.nextAt,['retry']);
  assert.equal(retry.attempt,2);
  assert(settleJob(state,{id:retry.id,token:retry.token,now:j.nextAt,outcome:'pass',receiptSha256:'b'.repeat(64)}));
  assert.deepEqual(j.history[0],previous);assert.equal(state.promotionAuthorized,false);
});
