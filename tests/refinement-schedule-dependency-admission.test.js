// Recovered automatic attempts must follow the canonical dependency timeline.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCycle, claimJobs, settleJob, expireLeases, scheduleBudget } from '../tools/refinement-schedule.mjs';
const digest='b'.repeat(64);
const cycle=()=>createCycle({revision:'a'.repeat(40),datasetSha256:'c'.repeat(64),scheduledAt:0});
const pass=(s,j,now)=>settleJob(s,{id:j.id,token:j.token,now,outcome:'pass',receiptSha256:digest});
function nativeLease(s,claimedAt) {
  const j=s.jobs['baseline-balance'],token='native',leaseUntil=claimedAt+scheduleBudget.leaseMs;
  Object.assign(j,{status:'running',attempts:1,token,leaseUntil,history:[{attempt:1,token,claimedAt,leaseUntil,outcome:null,receipt:null}]});
  return {id:j.id,token,leaseUntil};
}
function completedAnalysis(){const s=cycle(),[j]=claimJobs(s,10,['analysis']);assert(pass(s,j,20));return s;}
function rejectRunning(s,j) {
  const before=structuredClone(s);
  assert.equal(pass(s,j,21),false);
  assert.deepEqual(s,before);
  assert.throws(()=>expireLeases(s,j.leaseUntil),/Invalid running lease history/);
  assert.deepEqual(s,before);
  assert.throws(()=>claimJobs(s,j.leaseUntil,['new']),/Invalid running lease history/);
  assert.deepEqual(s,before);
}
test('a recovered running native lease cannot settle or expire before analysis has passed',()=>{
  const s=cycle(),j=nativeLease(s,10);rejectRunning(s,j);
});
test('a recovered native lease cannot predate the completion of analysis',()=>{
  const s=completedAnalysis(),j=nativeLease(s,19);rejectRunning(s,j);
});
test('a recovered completed native result cannot predate its prerequisite',()=>{
  const s=completedAnalysis(),[j]=claimJobs(s,20,['native']);assert(pass(s,j,21));
  const record=s.jobs[j.id].history[0];record.claimedAt=19;record.leaseUntil=19+scheduleBudget.leaseMs;
  const before=structuredClone(s);
  assert.throws(()=>claimJobs(s,22,['next']),/Invalid cycle job topology/);
  assert.deepEqual(s,before);
});
test('a legitimate same-tick native admission after analysis survives JSON recovery',()=>{
  let s=completedAnalysis();const [j]=claimJobs(s,20,['native']);s=JSON.parse(JSON.stringify(s));
  assert.equal(pass(s,j,21),true);assert.equal(s.jobs[j.id].status,'passed');
  assert.equal(claimJobs(s,21,['next'])[0].id,'baseline-reciprocal');assert.equal(s.promotionAuthorized,false);
});
