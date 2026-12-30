// tests/refinement-schedule-token-admission.test.js — Require explicit stable lease credentials.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCycle, claimJobs, expireLeases, settleJob } from '../tools/refinement-schedule.mjs';
const cycle=()=>createCycle({revision:'a'.repeat(40),datasetSha256:'c'.repeat(64),scheduledAt:0});
const pass=(state,token)=>settleJob(state,{id:'analysis',token,now:1,outcome:'pass',receiptSha256:'b'.repeat(64)});

test('a sparse array must never issue an undefined lease credential',()=>{
  const state=cycle(),before=structuredClone(state);
  assert.throws(()=>claimJobs(state,0,Array(1)),/Invalid claim/);
  assert.deepEqual(state,before);
});
test('a sparse token batch cannot expire an existing lease',()=>{
  const state=cycle(),[job]=claimJobs(state,0,['valid']),before=structuredClone(state);
  assert.throws(()=>claimJobs(state,job.leaseUntil,['next',,]),/Invalid claim/);
  assert.deepEqual(state,before);
});
test('validation and issuance use the same single-read token snapshot',()=>{
  const state=cycle(),tokens=['valid'];let reads=0;
  Object.defineProperty(tokens,0,{get:()=>++reads===1?'valid':undefined});
  const [job]=claimJobs(state,0,tokens);
  assert.equal(reads,1);assert.equal(job.token,'valid');assert.equal(state.jobs.analysis.history[0].token,'valid');
  assert(pass(state,'valid'));
});
test('a recovered malformed lease cannot settle with omitted or null credentials',()=>{
  for(const token of [undefined,null,'',123,'x'.repeat(129)]){
    const state=cycle();claimJobs(state,0,['valid']);
    state.jobs.analysis.token=token;state.jobs.analysis.history[0].token=token;
    const recovered=JSON.parse(JSON.stringify(state)),before=structuredClone(recovered);
    assert.equal(pass(recovered,token),false);assert.deepEqual(recovered,before);
    expireLeases(recovered,recovered.jobs.analysis.leaseUntil);
    assert.equal(recovered.jobs.analysis.status,'pending');
  }
});
test('an empty batch still performs maintenance and a dense valid batch can settle',()=>{
  const state=cycle(),[job]=claimJobs(state,0,['valid']);assert(pass(state,'valid'));
  const [native]=claimJobs(state,1,['native','spare']);assert.equal(native.id,'baseline-balance');
  assert.deepEqual(claimJobs(state,native.leaseUntil,[]),[]);
  assert.equal(state.jobs['baseline-balance'].history[0].outcome,'expired');
  assert.equal(state.promotionAuthorized,false);
});
