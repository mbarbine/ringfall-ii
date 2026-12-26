// tests/combat-liveness.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createCombatLiveness} from '../src/combat-liveness.js';
import {createRuntimeBoundary} from '../src/runtime-fault.js';
import {waitForOpeningInput} from '../src/quick-match.js';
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

// Exercise the actual opening policy with the diagnostic admission boundary.
for(const [label,mobile,closeStart] of [['mobile custom',true,false],['desktop close start',false,true]]){
 test(`${label}: deliberate idle time is excluded, first admitted authority step is measured`,()=>{
  let clock=100;const p=createCombatLiveness({now:()=>clock});
  const m={tick:0,options:{mode:'singles',closeStart,opening:'space'}};
  const flags={mobile,quick:false};
  p.matchActivity(m,true,clock);
  assert.equal(waitForOpeningInput(m,{},flags),true);
  clock+=9000;p.matchActivity(m,true,clock);
  assert.equal(p.report(clock).active,false);
  assert.equal(p.report(clock).channels.authority.maxProgressGapMs,0);
  assert.equal(waitForOpeningInput(m,{act:'kick'},flags),false);
  p.matchActivity(m,true,clock,true);
  const boundary=createRuntimeBoundary(()=>assert.fail('unexpected runtime fault'),p.measureStage);
  assert.equal(boundary.run('animation-frame',()=>m,()=>boundary.stage('simulation',()=>{clock+=5000;m.tick++;})),true);
  p.sample('authority',clock,m.tick);
  const r=p.report(clock);
  assert.equal(r.active,true);assert.equal(r.stages.simulation.maxSelfMs,5000);
  assert.equal(r.channels.authority.maxProgressGapMs,5000);assert.equal(r.channels.authority.advances,1);
 });
}
test('Quick match does not wait for a physical press before its first admitted simulation tick',()=>{
 let clock=0;const p=createCombatLiveness({now:()=>clock});
 const m={tick:0,options:{mode:'singles',closeStart:true,opening:'space'}};
 assert.equal(waitForOpeningInput(m,{},{mobile:true,quick:true}),false);
 p.matchActivity(m,true,clock,true);clock=5000;
 assert.equal(p.report(clock).channels.authority.progressAgeMs,5000);
 p.matchActivity(m,true,clock);assert.equal(p.report(clock).active,true);
 m.tick=1;p.sample('authority',clock,1);assert.equal(p.report(clock).channels.authority.maxProgressGapMs,5000);
});
test('ineligible admission does not arm tick zero, while admitted pause/resume excludes paused duration',()=>{
 const p=createCombatLiveness(),m={tick:0};
 p.matchActivity(m,false,0,true);p.matchActivity(m,true,100);
 assert.equal(p.report(100).active,false);
 p.matchActivity(m,true,200,true);p.matchActivity(m,false,250);
 p.matchActivity(m,true,10250);
 assert.equal(p.report(10250).active,true);
 assert.equal(p.report(10250).channels.authority.maxProgressGapMs,50);
 assert.equal(p.report(10250).channels.authority.progressAgeMs,0);
});
test('a new match identity and diagnostic reset cannot inherit a first-step admission',()=>{
 const p=createCombatLiveness(),a={tick:0},b={tick:0};
 p.matchActivity(a,true,0,true);p.matchActivity(b,true,20);
 assert.equal(p.report(20).active,false);
 p.matchActivity(a,true,30);assert.equal(p.report(30).active,false);
 p.matchActivity(a,true,40,true);p.reset();p.matchActivity(a,true,50);
 assert.equal(p.report(50).active,false);
 assert.equal(p.report(50).channels.authority.maxProgressGapMs,0);
});
test('invalid or regressing diagnostic time does not admit an opening',()=>{
 const p=createCombatLiveness(),m={tick:0};
 p.matchActivity(m,true,100);p.matchActivity(m,true,NaN,true);p.matchActivity(m,true,99,true);
 p.matchActivity(m,true,101);assert.equal(p.report(101).active,false);
});
test('a first-step failure keeps original exception attribution and elapsed evidence',()=>{
 let clock=0;const p=createCombatLiveness({now:()=>clock}),m={tick:0,version:39};
 const reports=[];const boundary=createRuntimeBoundary(f=>reports.push(f),p.measureStage);
 p.matchActivity(m,true,clock,true);
 assert.equal(boundary.run('animation-frame',()=>m,()=>boundary.stage('simulation',()=>{clock+=5000;throw Error('first step');})),false);
 assert.equal(reports.length,1);assert.equal(reports[0].stage,'simulation');assert.equal(reports[0].message,'first step');
 assert.equal(p.report(clock).stages.simulation.maxSelfMs,5000);
 p.matchActivity(m,false,clock);assert.equal(p.report(clock).channels.authority.maxProgressGapMs,5000);
});

// Keep opening-stage diagnostics distinct from admitted combat progress.
test('opening input stall is retained separately from admitted authority',()=>{
 let now=100;
 const p=createCombatLiveness({now:()=>now}),m={tick:0,version:39};
 const b=createRuntimeBoundary(()=>assert.fail('unexpected fault'),p.measureStage);
 p.matchActivity(m,true,now);
 now+=9000; // Deliberate player wait is not an authority stall or stage duration.
 p.matchActivity(m,true,now);
 assert.equal(b.run('input-timer',()=>m,()=>{
  b.stage('input',()=>{now+=5000;});
  p.matchActivity(m,true,now,true);
  b.stage('simulation',()=>{now+=16;m.tick++;});
  p.sample('authority',now,m.tick);
 }),true);
 const r=p.report(now);
 assert.equal(r.openingStages?.input.maxSelfMs,5000);
 assert.equal(r.openingStages?.input.samples,1);
 assert.equal(r.channels.authority.maxProgressGapMs,16);
 assert.equal(r.stages.input.samples,0);
 assert.equal(r.stages.simulation.maxSelfMs,16);
});

test('intentional idle, pause and invalid eligibility do not charge opening stage work',()=>{
 let now=0;
 const p=createCombatLiveness({now:()=>now}),m={tick:0};
 p.matchActivity(m,true,now);
 now+=9000;
 assert.equal(p.report(now).active,false);
 assert.equal(p.report(now).openingStages?.input.samples,0);
 p.activity(false,now);
 p.measureStage('input',()=>{now+=6000;});
 p.matchActivity(m,false,now,true);
 p.measureStage('input',()=>{now+=6000;});
 assert.equal(p.report(now).openingStages?.input.samples,0);
 assert.equal(p.report(now).channels.authority.maxProgressGapMs,0);
});

test('nested opening audio remains exclusive and a reset discards stale opening samples',()=>{
 let now=0;const p=createCombatLiveness({now:()=>now}),m={tick:0};
 p.matchActivity(m,true,now);
 p.measureStage('hud',()=>{now+=2;p.measureStage('audio',()=>{now+=5000;});now+=3;});
 let r=p.report(now);
 assert.equal(r.openingStages?.hud.maxSelfMs,5);
 assert.equal(r.openingStages?.audio.maxSelfMs,5000);
 assert.equal(r.stages.audio.samples,0);
 r.openingStages.audio.samples=999;
 assert.equal(p.report(now).openingStages.audio.samples,1);
 p.measureStage('input',()=>{now+=5000;p.reset();p.matchActivity(m,true,now);});
 assert.ok(Object.values(p.report(now).openingStages).every(s=>s.samples===0));
});

test('opening diagnostic timestamps preserve original error and exclude invalid clocks',()=>{
 let now=0,failClock=false;const reports=[];
 const p=createCombatLiveness({now:()=>{if(failClock)throw Error('clock');return now;}}),m={tick:0};
 const b=createRuntimeBoundary(f=>reports.push(f),p.measureStage);
 p.matchActivity(m,true,now);
 assert.equal(b.run('input-timer',()=>m,()=>b.stage('input',()=>{now+=10;failClock=true;throw Error('original');})),false);
 assert.equal(reports[0].stage,'input');
 assert.equal(reports[0].message,'original');
 assert.equal(p.report(now).openingStages?.input.samples,0);
});
