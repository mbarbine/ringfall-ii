// tests/refinement-schedule-manual-state.test.js — Preserve the explicit manual evidence boundary on recovery.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createCycle,claimJobs,settleJob,expireLeases,attestManual} from '../tools/refinement-schedule.mjs';
const digest='b'.repeat(64),cycle=()=>createCycle({revision:'a'.repeat(40),datasetSha256:'c'.repeat(64),scheduledAt:21600000});
const restore=s=>JSON.parse(JSON.stringify(s));
const pass=(s,j,now)=>settleJob(s,{id:j.id,token:j.token,now,outcome:'pass',receiptSha256:digest});
const attest=(s,id)=>attestManual(s,{id,receiptSha256:digest});
function ready(){const s=cycle();for(const [i,id] of ['analysis','baseline-balance','baseline-reciprocal'].entries()){const [j]=claimJobs(s,s.slot+i*2,[id]);assert.equal(j.id,id);assert(pass(s,j,s.slot+i*2+1));}return restore(s);}
const corruptions=[j=>{j.attempts=1;},j=>{j.history=[{attempt:1,claimedAt:21600000}];},j=>{j.token='stale';},j=>{j.leaseUntil=21600000;},j=>{j.nextAt++;},j=>{j.receipt='d'.repeat(64);}];
for(const [i,corrupt] of corruptions.entries())test(`pending manual gate rejects recovered corruption ${i+1} without rewriting evidence`,()=>{
 const s=ready();corrupt(s.jobs['candidate-holdout']);const recovered=restore(s),before=structuredClone(recovered);
 assert.equal(attest(recovered,'candidate-holdout'),false);assert.deepEqual(recovered,before);
});
test('recorded manual gate cannot carry a rewritten scheduling boundary',()=>{
 const s=ready();assert(attest(s,'candidate-holdout'));s.jobs['candidate-holdout'].nextAt++;const recovered=restore(s),before=structuredClone(recovered);
 assert.equal(attest(recovered,'review'),false);assert.deepEqual(recovered,before);
});
test('malformed pending manual gate cannot allow automatic expiry or settlement mutation',()=>{
 const s=cycle(),[j]=claimJobs(s,s.slot,['analysis']);s.jobs.review.attempts=1;const recovered=restore(s),before=structuredClone(recovered);
 assert.equal(pass(recovered,j,s.slot+1),false);assert.deepEqual(recovered,before);
 assert.throws(()=>expireLeases(recovered,j.leaseUntil),/Invalid cycle job topology/);assert.deepEqual(recovered,before);
 assert.throws(()=>claimJobs(recovered,j.leaseUntil,['new']),/Invalid cycle job topology/);assert.deepEqual(recovered,before);
});
test('legitimate manual evidence is explicit, ordered, recoverable and never grants promotion',()=>{
 let s=ready();assert.equal(attest(s,'review'),false);assert(attest(s,'candidate-holdout'));s=restore(s);assert(attest(s,'review'));s=restore(s);
 assert.deepEqual(claimJobs(s,s.slot+10,['unused']),[]);assert.equal(s.promotionAuthorized,false);assert.equal(s.jobs.review.receipt,digest);assert.equal(s.jobs.review.nextAt,s.slot);
});
