// tests/refinement-schedule-completed-history.test.js — Recovered completion markers must agree with retained evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCycle, claimJobs, settleJob, expireLeases, attestManual } from '../tools/refinement-schedule.mjs';
const digest='b'.repeat(64);
const cycle=()=>createCycle({revision:'a'.repeat(40),datasetSha256:'c'.repeat(64),scheduledAt:0});
const restore=s=>JSON.parse(JSON.stringify(s));
const pass=(s,j,now)=>settleJob(s,{id:j.id,token:j.token,now,outcome:'pass',receiptSha256:digest});
const attest=(s,id)=>attestManual(s,{id,receiptSha256:digest});
function completed(){const s=cycle(),[j]=claimJobs(s,1,['analysis']);assert(pass(s,j,2));return restore(s);}
function rejects(s){const before=structuredClone(s);assert.throws(()=>claimJobs(s,20,['new']),/Invalid cycle job topology/);assert.deepEqual(s,before);}
test('an empty recovered completion marker cannot unlock native work',()=>{
  const s=cycle();s.jobs.analysis.status='passed';rejects(s);
});
test('a completed automatic job needs a matching, timely terminal receipt',()=>{
  for(const corrupt of [j=>{j.receipt=null;},j=>{j.history[0].receipt='d'.repeat(64);},j=>{j.history[0].outcome='fail';},j=>{j.history[0].endedAt=j.history[0].leaseUntil;},j=>{j.attempts=2;},j=>{j.token='still-running';},j=>{j.history[0].token=null;}]){
    const s=completed();corrupt(s.jobs.analysis);rejects(s);
  }
});
test('a recovered manual completion cannot bypass its required automatic results',()=>{
  const s=cycle();s.jobs['candidate-holdout'].status='recorded';s.jobs['candidate-holdout'].receipt=digest;
  const before=structuredClone(s);assert.equal(attest(s,'review'),false);assert.deepEqual(s,before);rejects(s);
});
test('invalid completed evidence prevents maintenance and settlement mutation',()=>{
  const s=completed(),[j]=claimJobs(s,3,['native']);s.jobs.analysis.receipt='d'.repeat(64);
  const before=structuredClone(s);assert.equal(pass(s,j,4),false);assert.deepEqual(s,before);
  assert.throws(()=>expireLeases(s,j.leaseUntil),/Invalid cycle job topology/);assert.deepEqual(s,before);
});
test('legitimate completion and manual attestations survive JSON recovery',()=>{
  let s=completed();const [a]=claimJobs(s,3,['a']);assert(pass(s,a,4));const [b]=claimJobs(s,5,['b']);assert(pass(s,b,6));
  s=restore(s);assert(attest(s,'candidate-holdout'));s=restore(s);assert(attest(s,'review'));s=restore(s);
  assert.deepEqual(claimJobs(s,7,['unused']),[]);assert.equal(s.promotionAuthorized,false);
});
