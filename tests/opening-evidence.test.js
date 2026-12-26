// tests/opening-evidence.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createCombatLiveness} from '../src/combat-liveness.js';
import {createOpeningPreparationEvidence} from '../src/opening-frame.js';
import {checkOpeningCadence,checkOpeningPreparation} from '../tools/opening-evidence.mjs';

function fixture(){
 let now=100;const l=createCombatLiveness({now:()=>now}),prep=createOpeningPreparationEvidence(),m={tick:0};
 const token=1;
 const advance=ms=>{now+=ms;};
 const beat=()=>{l.sample('frame',now);l.sample('input',now);l.sample('render',now,0);};
 const open=()=>l.matchActivity(m,true,now);
 const admit=()=>{l.matchActivity(m,true,now,true);advance(16);m.tick=1;l.sample('authority',now,1);};
 const report=()=>({openingPreparation:prep.report(token),liveness:l.report(now)});
 const signal=()=>prep.record(token,125,{status:'signaled',elapsedMs:32,polls:2});
 return {l,prep,token,m,advance,beat,open,admit,report,signal};
}
test('preparation preserves distinct synchronous draw and fence time',()=>{
 const f=fixture();f.signal();assert.deepEqual(checkOpeningPreparation(f.report()),[]);
 assert.equal(f.report().openingPreparation.drawMs,125);
});
for(const status of ['unsupported','context-lost','fence-unavailable','deadline','signaled-late','wait-failed','unknown-result','canceled'])test(`preparation ${status} is never timely readiness`,()=>{
 const f=fixture();f.prep.record(f.token,125,{status,elapsedMs:32,polls:2});
 assert.ok(checkOpeningPreparation(f.report()).some(i=>i.path.endsWith('.status')));
});
test('no preparation record and malformed timing are not a successful gate',()=>{
 const f=fixture();assert.equal(checkOpeningPreparation(f.report()).length,1);
 f.prep.record(f.token,NaN,{status:'signaled',elapsedMs:-1,polls:0});assert.equal(checkOpeningPreparation(f.report()).length,3);
});
test('a deliberate nine-second idle is healthy when frame, input and render continue',()=>{
 const f=fixture();f.open();f.beat();for(let i=0;i<450;i++){f.advance(20);f.beat();}
 assert.equal(f.report().liveness.channels.authority.samples,0);
 f.admit();assert.deepEqual(checkOpeningCadence(f.report(),{requireIdle:true}),{issues:[],openingObserved:true});
});
test('a real observed opening gap remains a failure after the first authority tick',()=>{
 const f=fixture();f.open();f.beat();f.advance(5000);f.beat();f.admit();
 const r=checkOpeningCadence(f.report());assert.equal(r.openingObserved,true);
 assert.equal(r.issues.filter(i=>i.reason.includes('heartbeat exceeded')).length,3);
 assert.equal(f.report().liveness.channels.authority.maxProgressGapMs,16);
});
test('isolated synchronous input work is attributed and fails independently',()=>{
 const f=fixture();f.open();f.beat();f.l.measureStage('input',()=>f.advance(5000));f.admit();
 const result=checkOpeningCadence(f.report());assert.ok(result.issues.some(i=>i.path==='openingStages.input'));
 assert.equal(f.report().liveness.openingStages.input.maxSelfMs,5000);
});
test('quick admission with no idle samples cannot be counted as an idle qualification',()=>{
 const f=fixture();f.admit();assert.deepEqual(checkOpeningCadence(f.report()),{issues:[],openingObserved:false});
 assert.equal(checkOpeningCadence(f.report(),{requireIdle:true}).issues.length,3);
});
test('missing opening observer fields are never treated as passing',()=>{
 const f=fixture();const r=f.report();delete r.liveness.openingStages;delete r.liveness.openingChannels;
 assert.equal(checkOpeningCadence(r).issues.length,11);
});
test('intentional pause excludes inactive time and does not hide earlier starvation',()=>{
 const f=fixture();f.open();f.beat();f.advance(50);f.l.activity(false,150);f.advance(10000);f.open();f.beat();f.admit();
 assert.deepEqual(checkOpeningCadence(f.report(),{requireIdle:true}),{issues:[],openingObserved:true});
});
