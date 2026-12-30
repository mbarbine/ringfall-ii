// tests/refinement-schedule-settlement-history.test.js — Match recovered settlement to its open lease record.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCycle, claimJobs, settleJob, expireLeases } from '../tools/refinement-schedule.mjs';

const cycle=()=>createCycle({revision:'a'.repeat(40),datasetSha256:'c'.repeat(64),scheduledAt:0});
const receiptSha256='b'.repeat(64);
const settle=(state,job,now=101,outcome='pass')=>settleJob(state,{id:job.id,token:job.token,now,outcome,receiptSha256});
const recovered=(change)=>{
  const state=cycle(),[job]=claimJobs(state,100,['valid']);
  change(state.jobs.analysis);
  return {state:JSON.parse(JSON.stringify(state)),job};
};
const reject=(change)=>{
  const {state,job}=recovered(change),before=structuredClone(state);
  for(const outcome of ['pass','fail']){
    assert.equal(settle(state,job,101,outcome),false);
    assert.deepEqual(state,before);
  }
};

test('recovered running jobs with missing or invalid lease deadlines cannot settle',()=>{
  for(const deadline of [undefined,NaN,'1800100',1800100.5])reject(j=>{j.leaseUntil=deadline;});
});
test('settlement cannot rewrite an open record for a different token, attempt or deadline',()=>{
  for(const change of [h=>{h.token='other';},h=>{h.attempt=2;},h=>{h.leaseUntil++;},h=>{delete h.claimedAt;}])reject(j=>change(j.history[0]));
});
test('settlement cannot fabricate a missing historical attempt',()=>{
  reject(j=>{j.history=[];});
  reject(j=>{delete j.history;});
  reject(j=>{j.attempts=2;});
});
test('settlement cannot rewrite an already finalized historical receipt',()=>{
  reject(j=>Object.assign(j.history[0],{outcome:'fail',receipt:'d'.repeat(64),endedAt:100}));
  reject(j=>{j.history[0].receipt='d'.repeat(64);});
  reject(j=>{j.history[0].endedAt=100;});
});
test('a recovered deadline cannot be extended by changing both copies',()=>{
  reject(j=>{j.leaseUntil++;j.history[0].leaseUntil++;});
});
test('a valid recovered retry can settle against its own open record',()=>{
  const state=cycle(),[first]=claimJobs(state,100,['first']);
  expireLeases(state,first.leaseUntil);
  const now=state.jobs.analysis.nextAt,[job]=claimJobs(state,now,['second']);
  const restored=JSON.parse(JSON.stringify(state)),prior=structuredClone(restored.jobs.analysis.history[0]);
  assert.equal(settle(restored,job,now),true);
  assert.deepEqual(restored.jobs.analysis.history[0],prior);
  assert.equal(restored.jobs.analysis.history[1].receipt,receiptSha256);
  assert.equal(restored.promotionAuthorized,false);
});
