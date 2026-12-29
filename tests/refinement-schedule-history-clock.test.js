// tests/refinement-schedule-history-clock.test.js — Portable evidence chronology, without a database or provider.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCycle, claimJobs, expireLeases, settleJob } from '../tools/refinement-schedule.mjs';

const cycle=()=>createCycle({revision:'a'.repeat(40),datasetSha256:'c'.repeat(64),scheduledAt:0});
const pass=(state,job,now)=>settleJob(state,{id:job.id,token:job.token,now,outcome:'pass',receiptSha256:'b'.repeat(64)});

test('a recovered state cannot claim native work before analysis actually finished',()=>{
  let state=cycle();const [analysis]=claimJobs(state,100,['analysis']);
  assert(pass(state,analysis,200));state=JSON.parse(JSON.stringify(state));
  const before=structuredClone(state);
  assert.throws(()=>claimJobs(state,199,['native']),/clock.*regressed/i);
  assert.deepEqual(state,before);
  const [native]=claimJobs(state,200,['native']);
  assert.equal(native.id,'baseline-balance');
});
test('a second native claim cannot precede the first native completion',()=>{
  const state=cycle(),[analysis]=claimJobs(state,100,['analysis']);assert(pass(state,analysis,200));
  const [first]=claimJobs(state,300,['first']);assert(pass(state,first,400));
  const before=structuredClone(state);
  assert.throws(()=>claimJobs(state,399,['second']),/clock.*regressed/i);
  assert.deepEqual(state,before);
  assert.equal(claimJobs(state,400,['second'])[0].id,'baseline-reciprocal');
});
test('maintenance and claims reject a clock earlier than a recorded running claim',()=>{
  const state=cycle();claimJobs(state,100,['analysis']);const before=structuredClone(state);
  assert.throws(()=>expireLeases(state,99),/clock.*regressed/i);
  assert.throws(()=>claimJobs(state,99,['other']),/clock.*regressed/i);
  assert.deepEqual(state,before);
  assert.doesNotThrow(()=>expireLeases(state,100));
});
test('a recorded expired attempt establishes the lower bound, including after restart',()=>{
  const state=cycle(),[analysis]=claimJobs(state,100,['analysis']);expireLeases(state,analysis.leaseUntil);
  const recovered=JSON.parse(JSON.stringify(state)),before=structuredClone(recovered);
  assert.throws(()=>expireLeases(recovered,analysis.leaseUntil-1),/clock.*regressed/i);
  assert.deepEqual(recovered,before);
  const [retry]=claimJobs(recovered,recovered.jobs.analysis.nextAt,['retry']);
  assert.equal(retry.attempt,2);
  assert.equal(recovered.promotionAuthorized,false);
});
