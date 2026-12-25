// tests/combat-liveness.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createCombatLiveness} from '../src/combat-liveness.js';
import {createRuntimeBoundary} from '../src/runtime-fault.js';
const start=()=>{const p=createCombatLiveness();p.activity(true,0);for(const n of ['frame','input','authority','render'])p.sample(n,0,1);return p;};
test('healthy separate heartbeats and advancing pose ticks',()=>{
 const p=start();for(let i=1;i<=10;i++)for(const n of ['frame','input','authority','render'])p.sample(n,i*16,i+1);
 const r=p.report(160).channels;for(const c of Object.values(r)){assert.equal(c.samples,11);assert.equal(c.maxGapMs,16);}
 assert.equal(r.authority.advances,11);assert.equal(r.render.maxProgressGapMs,16);
});
test('authority stall while input and frame service continue',()=>{
 const p=start();for(let i=1;i<=320;i++){p.sample('frame',i*16);p.sample('input',i*16);p.sample('render',i*16,1);}
 const r=p.report(5120).channels;assert.equal(r.authority.ageMs,5120);assert.equal(r.render.ageMs,0);
 assert.equal(r.render.progressAgeMs,5120);assert.equal(r.input.maxGapMs,16);
});
test('render stalls while authority progresses',()=>{
 const p=start();for(let i=1;i<=320;i++){p.sample('input',i*16);p.sample('authority',i*16,i+1);}
 const r=p.report(5120).channels;assert.equal(r.render.ageMs,5120);assert.equal(r.authority.maxProgressGapMs,16);
});
test('main thread silence appears in all channel ages and persists after recovery',()=>{
 const p=start();let r=p.report(6000).channels;assert.ok(Object.values(r).every(c=>c.ageMs===6000));
 for(const n of ['frame','input','authority','render'])p.sample(n,6010,2);
 r=p.report(6010).channels;assert.ok(Object.values(r).every(c=>c.maxGapMs===6010));assert.equal(r.authority.maxProgressGapMs,6010);
});
test('intentional pause excludes inactive duration and retains preceding evidence',()=>{
 const p=start();p.sample('authority',30,2);p.activity(false,40);p.activity(false,10000);
 assert.equal(p.report(10000).channels.authority.ageMs,null);p.activity(true,12000);p.sample('authority',12016,3);
 const r=p.report(12016).channels;assert.equal(r.authority.maxGapMs,30);assert.equal(r.frame.maxGapMs,40);
});
test('missing first sample cannot masquerade as healthy',()=>{
 const p=createCombatLiveness();p.activity(true,100);const r=p.report(5300).channels;
 assert.equal(r.render.samples,0);assert.equal(r.render.ageMs,5200);assert.equal(r.render.progressAgeMs,5200);
});
test('repeated or regressing pose ticks do not count as progress',()=>{
 const p=start();p.sample('render',16,2);p.sample('render',32,1);p.sample('render',48,2);
 assert.equal(p.report(48).channels.render.advances,2);assert.equal(p.report(48).channels.render.progressAgeMs,32);
});
test('invalid samples, reset and report mutation do not poison evidence',()=>{
 const p=start();assert.equal(p.sample('authority',NaN,2),false);assert.equal(p.sample('render',1,NaN),false);
 assert.equal(p.sample('unknown',1,2),false);p.sample('frame',10);assert.equal(p.sample('frame',9),false);
 const r=p.report(10);r.channels.frame.samples=100;assert.equal(p.report(10).channels.frame.samples,2);
 p.reset();assert.equal(p.report(100).channels.frame.samples,0);assert.equal(p.report(100).active,false);
});

test('input starvation is distinct from advancing authority and render, and survives recovery',()=>{
 const p=start();
 for(let i=1;i<=320;i++){
  p.sample('frame',i*16);p.sample('authority',i*16,i+1);p.sample('render',i*16,i+1);
 }
 const stalled=p.report(5120).channels;
 assert.equal(stalled.input.samples,1);
 assert.equal(stalled.input.ageMs,5120);
 assert.equal(stalled.input.maxGapMs,5120);
 for(const name of ['frame','authority','render']){
  assert.equal(stalled[name].samples,321);
  assert.equal(stalled[name].ageMs,0);
  assert.equal(stalled[name].maxGapMs,16);
 }
 for(const name of ['authority','render']){
  assert.equal(stalled[name].advances,321);
  assert.equal(stalled[name].maxProgressGapMs,16);
 }
 p.sample('input',5128);
 const recovered=p.report(5128).channels;
 assert.equal(recovered.input.ageMs,0);
 assert.equal(recovered.input.maxGapMs,5128);
 assert.equal(recovered.authority.maxProgressGapMs,16);
 assert.equal(recovered.render.maxProgressGapMs,16);
});

test('pausing during isolated input starvation retains evidence until the next card reset',()=>{
 const p=start();
 for(let i=1;i<=320;i++){
  p.sample('frame',i*16);p.sample('authority',i*16,i+1);p.sample('render',i*16,i+1);
 }
 p.activity(false,5120);
 assert.equal(p.report(20000).channels.input.maxGapMs,5120);
 assert.equal(p.report(20000).channels.input.ageMs,null);
 p.activity(true,20000);
 for(const n of ['frame','input','authority','render'])p.sample(n,20016,322);
 const resumed=p.report(20016).channels;
 assert.equal(resumed.input.maxGapMs,5120);
 assert.equal(resumed.authority.maxProgressGapMs,16);
 assert.equal(resumed.render.maxProgressGapMs,16);
 p.reset();
 assert.equal(p.report(20016).channels.input.maxGapMs,0);
 assert.equal(p.report(20016).channels.input.samples,0);
});

function fixture(){
 let now=0;
 const p=createCombatLiveness({now:()=>now}),reports=[];
 const b=createRuntimeBoundary(f=>reports.push(f),p.measureStage);
 p.activity(true,0);
 return {p,b,reports,advance:ms=>{now+=ms;},report:()=>p.report(now),context:()=>({tick:12,version:39})};
}
for(const stage of ['simulation','render','hud','input','audio','haptics'])test(`isolated ${stage} five-second stall retains exclusive attribution`,()=>{
 const f=fixture();
 f.b.run('animation-frame',f.context,()=>{
  for(const n of ['input','simulation','render','hud'])f.b.stage(n,()=>{
   f.advance(2);
   if(n==='hud'){
    f.b.stage('audio',()=>f.advance(stage==='audio'?5000:3));
    f.b.stage('haptics',()=>f.advance(stage==='haptics'?5000:1));
   }
   if(n===stage)f.advance(5000);
  });
 });
 const r=f.report().stages;
 assert.ok(r[stage].maxSelfMs>=5000);
 for(const [name,record] of Object.entries(r))if(name!==stage)assert.ok(record.maxSelfMs<10,name);
 if(stage==='audio')assert.equal(r.hud.maxElapsedMs,5003);
 assert.equal(r.other.maxSelfMs,0);
 assert.equal(r[stage].maxSelfStage,stage);
 assert.deepEqual(f.reports,[]);
});
test('external main-thread silence is not misattributed to a completed stage',()=>{
 const f=fixture();f.p.sample('frame',0);f.advance(5000);
 const r=f.report();assert.equal(r.channels.frame.ageMs,5000);
 assert.ok(Object.values(r.stages).every(s=>s.samples===0));
});
test('nested failure attribution and original exception still survive timing',()=>{
 const f=fixture(),error=Error('GPU');
 assert.equal(f.b.run('animation-frame',f.context,()=>f.b.stage('hud',()=>f.b.stage('render',()=>{f.advance(20);throw error;}))),false);
 assert.equal(f.reports[0].stage,'render');assert.equal(f.reports[0].message,'GPU');
 assert.equal(f.report().stages.render.maxSelfMs,20);assert.equal(f.report().stages.hud.maxSelfMs,0);
});
test('reset and activity boundaries cannot transfer stale measurements',()=>{
 const f=fixture();f.b.run('animation-frame',f.context,()=>f.b.stage('hud',()=>{f.advance(5000);f.p.reset();f.p.activity(true,5000);}));
 assert.ok(Object.values(f.report().stages).every(s=>s.samples===0));
 f.b.run('animation-frame',f.context,()=>f.b.stage('render',()=>f.advance(4)));
 assert.equal(f.report().stages.render.maxSelfMs,4);
 f.p.activity(false,5004);f.b.run('animation-frame',f.context,()=>f.b.stage('audio',()=>f.advance(10000)));
 assert.equal(f.report().stages.audio.samples,0);
});
test('unrecognized stage labels remain constant-space and report snapshots are detached',()=>{
 const f=fixture();for(let i=0;i<200;i++)f.b.run('animation-frame',f.context,()=>f.b.stage('unrecognized-'+i,()=>f.advance(1)));
 const r=f.report();assert.equal(Object.keys(r.stages).length,8);assert.equal(r.stages.other.samples,400);
 r.stages.other.samples=0;assert.equal(f.report().stages.other.samples,400);
});
test('no observer is required and callbacks execute exactly once',()=>{
 let count=0;const b=createRuntimeBoundary(()=>assert.fail('unexpected error'));
 assert.equal(b.run('frame',()=>({}),()=>assert.equal(b.stage('audio',()=>++count),1)),true);assert.equal(count,1);
});
test('diagnostic clock failure cannot mask the original result or misattribute parent work',()=>{
 let calls=0;const p=createCombatLiveness({now:()=>{if(++calls===2)throw Error('clock failed');return calls;}});
 p.activity(true,0);
 const b=createRuntimeBoundary(()=>assert.fail('unexpected error'),p.measureStage);
 assert.equal(b.run('animation-frame',()=>({}),()=>assert.equal(b.stage('audio',()=>42),42)),true);
 assert.equal(p.report(10).stages.audio.samples,0);assert.equal(p.report(10).stages.other.samples,0);
});
test('a failing clock at stage exit cannot replace the original operation error',()=>{
 let calls=0;const p=createCombatLiveness({now:()=>{if(++calls===3)throw Error('clock failed');return calls;}});
 p.activity(true,0);const reports=[],b=createRuntimeBoundary(f=>reports.push(f),p.measureStage);
 assert.equal(b.run('animation-frame',()=>({}),()=>b.stage('audio',()=>{throw Error('original');})),false);
 assert.equal(reports[0].stage,'audio');assert.equal(reports[0].message,'original');
 assert.equal(p.report(10).stages.audio.samples,0);assert.equal(p.report(10).stages.other.samples,0);
});
