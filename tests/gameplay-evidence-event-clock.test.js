// tests/gameplay-evidence-event-clock.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGameplayEvidence} from '../src/gameplay-evidence.js';
const contact=(n,t,slot=0,outcome='hit')=>({n,t,type:'kick',attacker:slot,defender:1-slot,outcome,loss:outcome==='hit'?4:outcome==='block'?.25:0});
const match=(tick=10)=>({tick,players:[{slot:0,mode:'ready'},{slot:1,mode:'ready'}],events:[]});
for(const slot of [0,1])for(const outcome of ['hit','block','miss'])test(`future ${outcome} from seat ${slot} cannot consume event identity`,()=>{
 const a=createGameplayEvidence(),m=match(),current=contact(1,10,1-slot),future=contact(2,11,slot,outcome);
 m.events=[future,current];a.authority(m);a.authority(m);
 let r=a.report('poll');assert.deepEqual(r.events.map(e=>e.n),[1]);assert.equal(r.eventCounts.kick,1);
 assert.equal(r.impactIntegrity.observed,1);assert.equal(r.impactIntegrity.missing,0);assert.equal(r.impactIntegrity.hitLoss,4);
 assert.equal(r.impactIntegrity.blockLoss,0);assert.equal(r.impactIntegrity.duplicates,0);
 assert.ok(r.issues.some(i=>i.code==='invalid-event-tick'&&i.n===2));
 m.tick=11;m.events=[current,future];a.authority(m);a.authority(m);
 r=a.report('poll');assert.deepEqual(r.events.map(e=>e.n),[1,2]);assert.equal(r.eventCounts.kick,2);
 assert.equal(r.impactIntegrity.observed,2);assert.equal(r.impactIntegrity.missing,0);assert.equal(r.impactIntegrity.hitLoss,outcome==='hit'?8:4);
 assert.equal(r.impactIntegrity.blockLoss,outcome==='block'?.25:0);assert.equal(r.impactIntegrity.lossOnMiss,0);
});
for(const tick of [-1,NaN,Infinity,1.5,'10',null,Number.MAX_SAFE_INTEGER+1])test(`invalid explicit event tick ${String(tick)} leaves identity unconsumed`,()=>{
 const a=createGameplayEvidence(),m=match();m.events=[contact(1,tick)];a.authority(m);
 let r=a.report('poll');assert.equal(r.events.length,0);assert.equal(r.impactIntegrity.observed,0);assert.equal(r.issues[0].code,'invalid-event-tick');
 m.events=[contact(1,10)];a.authority(m);r=a.report('poll');assert.equal(r.impactIntegrity.hitLoss,4);assert.equal(r.events.length,1);
});
test('invalid authority clock rejects timed records without poisoning the next valid frame',()=>{
 const a=createGameplayEvidence(),m=match(NaN);m.events=[contact(1,0)];a.authority(m);
 assert.equal(a.report('poll').events.length,0);m.tick=0;a.authority(m);
 assert.equal(a.report('poll').events.length,1);assert.equal(a.report().impactIntegrity.hitLoss,4);
});
test('a malformed rewrite of an already admitted contact is still diagnosed',()=>{
 const a=createGameplayEvidence(),m=match();m.events=[contact(1,10)];a.authority(m);
 m.events=[contact(1,11,1,'miss')];a.authority(m);a.authority(m);
 const r=a.report('poll');assert.equal(r.impactIntegrity.mutations,1);assert.equal(r.impactIntegrity.hitLoss,4);
 assert.equal(r.events[0].outcome,'hit');assert.ok(r.issues.some(i=>i.code==='invalid-event-tick'));
});
test('opening tick, same-tick contacts, untimed legacy records and reset remain supported',()=>{
 const a=createGameplayEvidence(),m=match(0);m.events=[contact(1,0),contact(2,0,1,'block'),contact(3,undefined,0,'miss')];
 a.authority(m);a.authority(m);let r=a.report('poll');assert.equal(r.events.length,3);assert.equal(r.invalid,0);
 assert.equal(r.impactIntegrity.hitLoss,4);assert.equal(r.impactIntegrity.blockLoss,.25);assert.equal(r.impactIntegrity.missing,0);
 a.reset();m.events=[contact(1,0,1)];a.authority(m);r=a.report('poll');assert.equal(r.events.length,1);assert.equal(r.impactIntegrity.hitLoss,4);
});
