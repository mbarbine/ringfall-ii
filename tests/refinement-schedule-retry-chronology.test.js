// tests/refinement-schedule-retry-chronology.test.js — Reject impossible recovered retry timelines.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCycle, claimJobs, settleJob, expireLeases, scheduleBudget } from '../tools/refinement-schedule.mjs';
const digest='b'.repeat(64);
const settle=(s,j,now,outcome='pass')=>settleJob(s,{id:j.id,token:j.token,now,outcome,receiptSha256:digest});
function failedNative(){
  const s=createCycle({revision:'a'.repeat(40),datasetSha256:'c'.repeat(64),scheduledAt:0});
  const [a]=claimJobs(s,10,['analysis']);assert(settle(s,a,20));
  const [j]=claimJobs(s,20,['first']);assert(settle(s,j,21,'fail'));
  return s;
}
const native=s=>s.jobs['baseline-balance'];
const recover=s=>JSON.parse(JSON.stringify(s));
function beforeAnalysis(s){const h=native(s).history[0];h.claimedAt=19;h.leaseUntil=19+scheduleBudget.leaseMs;}
function earlyRetry(s){const j=native(s),h=j.history[1];h.claimedAt--;h.leaseUntil--;if(j.status==='running')j.leaseUntil--;}
function rejectClaim(s,now,error){const before=structuredClone(s);assert.throws(()=>claimJobs(s,now,['new']),error);assert.deepEqual(s,before);}
function rejectRunning(s,lease,now){const before=structuredClone(s);assert.equal(settle(s,lease,now),false);assert.deepEqual(s,before);assert.throws(()=>expireLeases(s,native(s).leaseUntil),/Invalid running lease history/);assert.deepEqual(s,before);}
test('recovered pending native failure cannot precede analysis completion',()=>{
  const s=recover(failedNative());beforeAnalysis(s);rejectClaim(s,native(s).nextAt,/Invalid pending lease history/);
});
test('a recovered running retry cannot bypass the original backoff',()=>{
  let s=failedNative();const now=native(s).nextAt,[lease]=claimJobs(s,now,['second']);s=recover(s);earlyRetry(s);rejectRunning(s,lease,now);
});
test('a recovered running retry must retain a real failed or expired predecessor',()=>{
  let s=failedNative();const now=native(s).nextAt,[lease]=claimJobs(s,now,['second']);s=recover(s);native(s).history[0].outcome='pass';rejectRunning(s,lease,now);
});
test('a completed native retry cannot hide premature or impossible earlier attempts',()=>{
  for(const change of [beforeAnalysis,earlyRetry,s=>{native(s).history[0].outcome='pass';}]){
    let s=failedNative();const now=native(s).nextAt,[lease]=claimJobs(s,now,['second']);assert(settle(s,lease,now));s=recover(s);change(s);rejectClaim(s,now,/Invalid cycle job topology/);
  }
});
test('valid failed then expired attempts retain exact retry boundaries and evidence',()=>{
  let s=failedNative();const [second]=claimJobs(s,native(s).nextAt,['second']);expireLeases(s,second.leaseUntil);s=recover(s);const j=native(s),prior=structuredClone(j.history),now=j.nextAt;
  assert.deepEqual(claimJobs(s,now-1,[]),[]);const [third]=claimJobs(s,now,['third']);assert.equal(third.id,j.id);assert(settle(s,third,now));assert.deepEqual(j.history.slice(0,2),prior);assert.equal(s.promotionAuthorized,false);
});
