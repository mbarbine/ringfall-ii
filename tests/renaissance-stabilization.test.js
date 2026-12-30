import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {qualificationPlan} from '../tools/qualification-plan.mjs';
import {evaluateStabilizationBatches,readStabilizationContract} from '../tools/check-stabilization-batches.mjs';
import {extraPlan,verifySoak} from '../tools/renaissance/stabilization-stages.mjs';
import {assemble,extraRows,regularRows} from '../tools/renaissance/stabilization-review.mjs';
import {hash,json} from '../tools/dockyard/workspace.mjs';

const revision='4'.repeat(40),contract=readStabilizationContract();
const now='2026-01-02T01:00:00.000Z',observedAt='2026-01-02T00:10:00.000Z';
const source={revision,tree:'5'.repeat(40),inventoryBlob:'6'.repeat(40),committedAt:'2026-01-01T00:00:00.000Z',tracked:1};
const identity={reference:'test-results/source/identity.json',sha256:'1'.repeat(64)};
const folder='stabilization-Abc123',path='test-results/'+folder,plan=extraPlan(path);
const summary=()=>({node:'v24.24.0',finishedAt:observedAt,
  stages:qualificationPlan(revision,null,'program').map(r=>({...r,status:'pass',durationMs:4}))});
const ordinary=q=>regularRows(q,'qualification-XYZ123','7'.repeat(64));
const evaluate=rows=>evaluateStabilizationBatches({revision,inventoryIds:contract.inventory.ids,sourceIdentity:source,
  receipt:assemble(source,now,identity,rows),contract,now});

test('exact command mapping excludes ungated Fight Lab and never infers build or replay',()=>{
  const rows=ordinary(summary());
  assert.equal(rows.length,9);
  assert.deepEqual(rows.map(r=>r.id),['modern','art','archive','controls','unit','legacy','contact','rooms','browser']);
  assert.equal(new Set([...rows,...plan].map(x=>x.id)).size,16);
  assert.deepEqual(plan.find(r=>r.id==='replay').sourceReferences,
    ['tests/replay-tape.test.js','tests/archive-authority-boundary.test.js','tests/historical-authority-parity.test.js']);
  const check=evaluate(rows);
  assert.equal(check.exitCode,1);
  assert.equal(check.counts.passedStages,9);
  assert.equal(check.counts.completeMoves,0);
  assert.equal(check.counts.acceptedBatches,0);
  assert.throws(()=>assemble(source,now,identity,[...rows,rows[0]]),/repeated/);
});
test('failed and unexecuted stages remain distinct in the engineering receipt',()=>{
  const q=summary();
  q.stages.find(r=>r.id==='rooms').status='fail';
  q.stages.find(r=>r.id==='browser').status='not-run';
  const rows=ordinary(q),receipt=assemble(source,now,identity,rows);
  assert.ok(receipt.evidence.some(r=>r.id==='stage-rooms'&&r.outcome==='fail'));
  assert.ok(!receipt.evidence.some(r=>r.id==='stage-browser'));
  assert.equal(evaluate(rows).counts.passedStages,7);
  assert.deepEqual(receipt.moves,[]);
  assert.equal(receipt.handoff.userTesting,'pending');
  assert.equal(receipt.handoff.releaseApproval,'pending');
});
test('unsupported runtime, unchecked assets and changed commands cannot enter the ledger',()=>{
  for(const edit of [q=>q.node='v22.18.0',q=>q.node='v20.20.0',
    q=>q.stages[1].status='fail',q=>q.stages[0].command.push('--skip')]){
    const q=summary();edit(q);assert.throws(()=>ordinary(q));
  }
  for(const name of ['other','stabilization-ab','test-results/stabilization-/dir','test-results/stabilization-X/..'])
    assert.throws(()=>extraPlan(name));
});
test('a documented 16-stage fixture still supplies no move, experience or release evidence',()=>{
  const more=plan.map(s=>({...s,durationMs:20,status:'pass',observedAt,caseIds:[s.id],
    artifactSha256:hash(s.id),reference:s.log}));
  const actual=evaluate([...ordinary(summary()),...more]);
  assert.equal(actual.exitCode,1);assert.equal(actual.counts.passedStages,16);
  assert.equal(actual.counts.acceptedBatches,1);assert.equal(actual.counts.completeMoves,0);
  assert.equal(actual.accepted,false);
});

test('a soak requires actual active time, frames, inputs, ticks, build and error-free cards',()=>{
  const soak={kind:'renaissance-endurance',schema:1,revision,quality:'cinema',mode:'combat',
    authorityHz:60,wallTargetMs:600000,indexSha256:identity.sha256,errors:[],passed:true,
    startedAt:'2026-01-01T00:00:00.000Z',finishedAt:observedAt,rematches:0,authorityTicks:36000,
    desktop:{width:960,height:540},graphics:{renderer:'fixture',browser:'fixture'},
    activeMs:600001,cards:[{activeMs:600001,ticks:36000,frames:2,samples:[
      {tick:1,frames:1,elapsedMs:1,maxGapMs:10,invalid:0,faults:0,traceInvalid:0},
      {tick:36000,frames:2,elapsedMs:600001,attempted:1,maxGapMs:10,invalid:0,faults:0,traceInvalid:0}
    ]}]};
  const check=s=>verifySoak(s,'combat-soak',revision,identity.sha256);
  check(soak);
  for(const edit of [s=>s.revision='1'.repeat(40),s=>s.indexSha256=null,s=>s.activeMs=599999,
    s=>s.cards[0].samples[0].maxGapMs=5000,s=>s.cards[0].samples[1].faults=1,s=>s.graphics=null,
    s=>s.authorityTicks--,s=>s.errors.push('fault'),s=>s.cards[0].frames--,s=>s.cards[0].samples.pop(),
    s=>s.cards[0].samples[1].attempted=0,s=>s.quality='performance',s=>s.startedAt=s.finishedAt]){
    const copy=structuredClone(soak);edit(copy);assert.throws(()=>check(copy));
  }
  assert.throws(()=>verifySoak(soak,'rematch-soak',revision,identity.sha256));
});

test('supplement verifies raw logs and explicit skips after build failure',async t=>{
  const root=await mkdtemp(join(tmpdir(),'frwf-f-stage-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const save=(p,data)=>writeFile(join(root,p),data,{mode:0o600});
  await mkdir(join(root,path),{recursive:true});
  const q={kind:'stabilization-extra',schema:1,source,node:'v24.24.0',releaseAuthorized:false,
    startedAt:'2026-01-02T00:00:00.000Z',finishedAt:observedAt,rows:[]};
  for(const [i,{id,command,log,measurement}] of plan.entries()){
    if(measurement){q.rows.push({id,status:'not-run',reason:'missing build'});continue;}
    const startedAt=new Date(Date.parse(q.startedAt)+1000*i).toISOString();
    const row={id,command,startedAt,durationMs:100,observedAt:new Date(Date.parse(startedAt)+100).toISOString(),
      status:i?'pass':'fail',exitCode:i?0:1,error:null,signal:null,logSha256:hash(id)};
    await save(log,id);await save(path+'/'+id+'.json',json(row));q.rows.push(row);
  }
  await save(path+'/stages.json',json(q));
  const read=()=>extraRows(root,source,folder,now);
  const rows=await read();
  assert.equal(rows.length,5);assert.equal(rows[0].status,'fail');
  assert.equal(evaluate([...ordinary(summary()),...rows]).counts.passedStages,13);
  await save(plan[0].log,'different');
  await assert.rejects(read,/log changed/);
  await save(plan[0].log,'build');q.rows.reverse();await save(path+'/stages.json',json(q));
  await assert.rejects(read,/stage order/);
});
