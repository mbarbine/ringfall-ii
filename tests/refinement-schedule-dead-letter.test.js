// tests/refinement-schedule-dead-letter.test.js — Validate exhausted recovered attempts without erasing evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createCycle, claimJobs, settleJob, expireLeases, scheduleBudget } from '../tools/refinement-schedule.mjs';
import { RefinementLedger } from '../tools/refinement-ledger.mjs';
const digest='b'.repeat(64), hash=x=>createHash('sha256').update(x).digest('hex');
const cycle=()=>createCycle({revision:'a'.repeat(40),datasetSha256:'c'.repeat(64),scheduledAt:0});
const settle=(s,j,now,outcome='pass')=>settleJob(s,{id:j.id,token:j.token,now,outcome,receiptSha256:digest});
const recover=s=>JSON.parse(JSON.stringify(s));
function exhausted(s=cycle(),id='analysis',now=0){
  const j=s.jobs[id];
  for(let i=0;i<scheduleBudget.attempts;i++){
    const [lease]=claimJobs(s,now,[`${id}-${i}`]);assert.equal(lease.id,id);
    if(i===0)assert(settle(s,lease,now,'fail'));else expireLeases(s,lease.leaseUntil);
    now=j.nextAt;
  }
  assert.equal(j.status,'dead-letter');return recover(s);
}
function reject(s,now){const before=structuredClone(s);assert.throws(()=>claimJobs(s,now,['fresh']),/Invalid cycle job topology/);assert.deepEqual(s,before);assert.throws(()=>expireLeases(s,now),/Invalid cycle job topology/);assert.deepEqual(s,before);}
test('a forged dead-letter status cannot silently skip all automatic attempts',()=>{
  const s=cycle();s.jobs.analysis.status='dead-letter';reject(recover(s),0);
});
test('terminal records must retain all exhausted attempts and original closed lease history',()=>{
  for(const mutate of [j=>j.history.pop(),j=>j.attempts--,j=>{j.history[0].outcome='pass';},j=>{j.history[1].claimedAt--;j.history[1].leaseUntil--;},j=>{j.history[2].endedAt--;},j=>{j.token='stale';},j=>{j.leaseUntil=0;},j=>{j.nextAt--;},j=>{j.receipt=null;}]){
    const s=exhausted();mutate(s.jobs.analysis);reject(s,s.jobs.analysis.nextAt+1);
  }
});
test('a recovered terminal native history cannot predate analysis completion',()=>{
  const s=cycle(),[a]=claimJobs(s,10,['analysis']);assert(settle(s,a,20));
  const x=exhausted(s,'baseline-balance',20),j=x.jobs['baseline-balance'];
  j.history[0].claimedAt=19;j.history[0].leaseUntil=19+scheduleBudget.leaseMs;reject(x,j.nextAt);
});
test('valid mixed failure and expiry exhaustion preserves the last failure receipt',()=>{
  const s=exhausted(),j=s.jobs.analysis,before=structuredClone(s);assert.equal(j.receipt,digest);
  assert.deepEqual(claimJobs(s,j.nextAt,['no-fourth']),[]);expireLeases(s,j.nextAt);assert.deepEqual(s,before);
});
test('corrupt terminal history in another SQLite cycle cannot advance the clock or admit work',t=>{
  const l=new RefinementLedger(':memory:');t.after(()=>l.close());
  function register(letter){const report={schema:1,revision:letter.repeat(40),promotionAuthorized:false,holdoutUsedForTuning:false};const datasetSha256=hash('synthetic');const schedule=createCycle({revision:report.revision,datasetSha256,scheduledAt:0});schedule.jobs.analysis.receipt=hash(JSON.stringify(report));return l.register({schema:1,report,datasetSha256,schedule,startedAt:0,finishedAt:0,promotionAuthorized:false});}
  const a=register('a'),b=register('b');a.jobs['baseline-balance'].status='dead-letter';l.save(a);
  const raw=()=>({rows:l.db.prepare('SELECT id,state FROM cycles ORDER BY id').all(),clock:l.db.prepare('SELECT seen_at FROM baseline_clock WHERE id=1').get()});const before=raw();assert.throws(()=>l.claim(b.id,1),/Invalid cycle job topology/);assert.deepEqual(raw(),before);
});
