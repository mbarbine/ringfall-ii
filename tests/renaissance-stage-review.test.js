import test from 'node:test';
import assert from 'node:assert/strict';
import {qualificationPlan,runQualificationStages} from '../tools/qualification-plan.mjs';
import {stageReview} from '../tools/renaissance/stage-review.mjs';
import {account} from '../tools/renaissance/gates.mjs';
import {hash} from '../tools/dockyard/workspace.mjs';

const revision='c'.repeat(40),source='a'.repeat(64);
const report={bytes:18,sha256:'e'.repeat(64)};
const start=Date.UTC(2026,0,4),now=start+6000;
const options={revision,source,now,committedAt:start-1000};
const pinned={sha256:'b'.repeat(64),file:'/private/run/input-receipt.json'};
function study(failure,scope='program',input=null){
  let clock=start;
  const result=runQualificationStages(qualificationPlan(revision,input?.file,scope),{
    verify(){},run:(_,id)=>({status:id===failure?1:0}),now:()=>clock+=10});
  const browser=result.stages.find(s=>s.id==='browser').status!=='not-run';
  return {schema:2,kind:'local-release-qualification',revision,node:'v24.24.0',gateScope:scope,
    receiptSha256:input?.sha256??null,startedAt:new Date(start).toISOString(),releaseAuthorized:false,
    browserArtifacts:{status:browser?'executed':'not-run',report:browser?{...report}:null},
    evidence:failure?null:{assets:[]},outcome:failure?'failed':'local-checks-passed',
    ...result,finishedAt:new Date(clock).toISOString()};
}
function ledger({review,files}){
  const stabilization={accepted:false,exitCode:1,scope:'stabilization-pre-user-testing',revision};
  return account({...options,receipt:review,stabilization,
    verify:r=>files.some(f=>r.file===f.file&&r.sha256===hash(f.body))});
}
test('a stopped unit suite retains its real failed check without attributing later work',()=>{
  const result=stageReview(study('suite'),options),r=ledger(result);
  assert.deepEqual(r.gates[0].records.map(x=>x.check),['modern','art','archive']);
  assert.equal(r.gates[1].status,'BLOCKED');
  assert.deepEqual(r.gates[1].records.map(x=>x.outcome),['pass','fail']);
  assert.equal(result.summary.stages.at(-1).status,'not-run');
  assert.equal(result.files.length,5);
  assert.equal(r.qualified,0);
});
test('a missing program receipt cannot turn prior successful browser stages into approval',()=>{
  const r=ledger(stageReview(study('gates'),{...options,report}));
  assert.equal(r.gates[11].supplied,2);
  assert.equal(r.gates[13].records[0].check,'program');
  assert.equal(r.gates[13].status,'BLOCKED');
  assert.equal(r.gates[10].supplied,0);
  assert.equal(r.gates[8].supplied,0);
  assert.equal(r.releaseAuthorized,false);
});
test('retain browser report identity and scope, exclude original paths and all attestations',()=>{
  const source=study(null,'charter',pinned);
  const data=stageReview(source,{...options,pinned,report});
  assert.match(data.files.find(x=>x.file==='R11-browser.json').body,/e{64}/);
  assert.doesNotMatch(JSON.stringify(data),/private|attestations/);
  assert.equal(ledger(data).gates[13].records[0].check,'charter');
  assert.equal(ledger(data).qualified,0);
});
test('a failed browser with no report can never contribute a passing check',()=>{
  const q=study('browser');q.browserArtifacts.report=null;
  assert.equal(ledger(stageReview(q,options)).gates[11].status,'BLOCKED');
  const passed=study('gates');passed.browserArtifacts.report=null;
  assert.throws(()=>stageReview(passed,options),/missing browser/);
});
test('post-run evidence failures remain failures even after every local command passes',()=>{
  const q=study(null,'program',pinned);
  Object.assign(q,{evidence:null,evidenceError:'unavailable',failedStage:'evidence',outcome:'failed'});
  const result=stageReview(q,{...options,pinned,report});
  assert.equal(result.summary.failedStage,'evidence');
  assert.equal(ledger(result).gates[13].status,'BLOCKED');
  assert.equal(ledger(result).qualified,0);
});
test('reject a different receipt, browser report, omitted stage, impossible chronology or invented success',()=>{
  for(const mutate of [
    q=>q.revision='d'.repeat(40),q=>q.releaseAuthorized=true,q=>q.receiptSha256='f'.repeat(64),
    q=>q.stages[0].command.push('--silent'),q=>q.stages[1].exitCode=2,
    q=>q.stages[1].signal='SIGTERM',q=>q.stages.pop(),q=>q.stages.reverse(),
    q=>q.startedAt=new Date(now).toISOString(),q=>q.stages[0].durationMs=555555,
    q=>q.browserArtifacts.report.bytes++,q=>q.browserArtifacts.report.sha256=source,
    q=>q.outcome='local-checks-passed',q=>q.failedStage=null,q=>q.stages[3].status='not-run'
  ]){
    const q=study('gates');mutate(q);
    assert.throws(()=>stageReview(q,{...options,report}),/Inconsistent/);
  }
});
