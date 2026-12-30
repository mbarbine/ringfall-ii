// tests/refinement-schedule-topology.test.js — Recovered job topology must not rewrite the schedule contract.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCycle, claimJobs, settleJob, expireLeases, attestManual } from '../tools/refinement-schedule.mjs';

const receiptSha256='b'.repeat(64);
const cycle=()=>createCycle({revision:'a'.repeat(40),datasetSha256:'c'.repeat(64),scheduledAt:0});
const recovered=s=>JSON.parse(JSON.stringify(s));
const pass=(s,j,now)=>settleJob(s,{id:j.id,token:j.token,now,outcome:'pass',receiptSha256});
const attest=(s,id)=>attestManual(s,{id,receiptSha256});
function analysisDone(){const s=cycle(),[j]=claimJobs(s,1,['analysis']);assert(pass(s,j,2));return recovered(s);}
function rejectsClaim(s,now=3){const before=structuredClone(s);assert.throws(()=>claimJobs(s,now,['new','other']),/Invalid cycle job topology/);assert.deepEqual(s,before);}

test('recovered manual gates cannot become automatic or lose dependencies',()=>{
  for(const change of [j=>{j.manual=false;},j=>{j.requires=[];},j=>{j.resource='io';}]){
    const s=analysisDone();change(s.jobs['candidate-holdout']);rejectsClaim(s);
  }
});
test('automatic resource and dependency definitions cannot bypass native capacity or analysis',()=>{
  const s=analysisDone();s.jobs['baseline-reciprocal'].resource='io';rejectsClaim(s);
  const fresh=cycle();fresh.jobs['baseline-balance'].requires=[];rejectsClaim(fresh);
});
test('missing, extra and relabeled jobs are rejected before claiming',()=>{
  for(const change of [s=>{delete s.jobs.review;},s=>{s.jobs.extra={...s.jobs.analysis,id:'extra'};},s=>{s.jobs.analysis.id='review';}]){
    const s=cycle();change(s);rejectsClaim(s);
  }
});
test('maintenance refuses a changed running resource before expiry or capacity accounting',()=>{
  const s=analysisDone(),[j]=claimJobs(s,3,['native']);s.jobs[j.id].resource='io';const before=structuredClone(s);
  assert.throws(()=>expireLeases(s,j.leaseUntil),/Invalid cycle job topology/);assert.deepEqual(s,before);
});
test('settlement and manual attestation reject changed topology without rewriting evidence',()=>{
  const s=cycle(),[j]=claimJobs(s,1,['analysis']);s.jobs.review.requires=[];const before=structuredClone(s);
  assert.equal(pass(s,j,2),false);assert.equal(attest(s,'review'),false);assert.deepEqual(s,before);
});
test('manual status and no-promotion boundary cannot be relabeled into a running job',()=>{
  const s=cycle();s.jobs.review.status='running';rejectsClaim(s);
  const p=cycle();p.promotionAuthorized=true;rejectsClaim(p);
});
test('normal recovered topology retains serial native claims and explicit manual review',()=>{
  let s=analysisDone();const [a]=claimJobs(s,3,['a','unused']);assert.equal(a.id,'baseline-balance');assert.equal(claimJobs(s,4,['blocked']).length,0);assert(pass(s,a,5));
  s=recovered(s);const [b]=claimJobs(s,6,['b']);assert.equal(b.id,'baseline-reciprocal');assert(pass(s,b,7));assert.equal(claimJobs(s,8,['not-manual']).length,0);assert.equal(attest(s,'review'),false);assert(attest(s,'candidate-holdout'));assert(attest(s,'review'));assert.equal(s.promotionAuthorized,false);
});
