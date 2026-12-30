// tests/gameplay-evidence-event-snapshot.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGameplayEvidence} from '../src/gameplay-evidence.js';

// Staged authority pages exercise the real bounded collector, not rendered contact.
function fixture(limit=3){
 const evidence=createGameplayEvidence(limit);
 const match={version:39,tick:20,phase:'live',players:[{slot:0,mode:'ready'},{slot:1,mode:'ready'}],events:[]};
 return {evidence,match};
}
for(const [slot,outcome,loss] of [[0,'hit',4.25],[1,'block',.25],[0,'miss',0]])test(`${outcome}: observed nested contact stays immutable after authority mutation`,()=>{
 const {evidence,match}=fixture();
 const event={n:1,t:20,type:'kick',attacker:slot,defender:1-slot,outcome,loss,contact:{point:[.1,.2,.3],normal:{x:1,y:0,z:0}}};
 match.events=[event];evidence.authority(match);
 const original=evidence.report('poll');
 event.contact.point[0]=9;event.contact.normal.x=-1;
 // No subsequent observation is necessary for the collector to preserve the original.
 assert.deepEqual(evidence.report('poll').events,original.events);
 evidence.authority(match);
 const actual=evidence.report('poll');
 assert.deepEqual(actual.events,original.events);
 assert.equal(actual.eventCounts.kick,1);
 assert.equal(actual.impactIntegrity.observed,1);
 assert.equal(actual.impactIntegrity[`${outcome==='miss'?'other':outcome}Loss`],loss);
});
test('nested transfer and support evidence remains detached while new events evict old rows',()=>{
 const {evidence,match}=fixture(2);
 const first={n:1,t:18,type:'transition',slot:0,chain:'grip',from:'ready',transfers:[{from:0,to:1}],support:{hands:[{side:1,point:[1,2,3]}]}};
 const second={n:2,t:19,type:'transition',slot:1,transfers:[{from:1,to:0}],support:{hands:[{side:-1,point:[4,5,6]}]}};
 match.events=[first,second];evidence.authority(match);
 const original=evidence.report().events;
 first.transfers[0].to=9;second.support.hands[0].point[0]=99;second.transfers[0].to=8;
 match.events=[second,{n:3,t:20,type:'kick',attacker:0,defender:1,outcome:'miss',loss:0}];
 evidence.authority(match);
 const actual=evidence.report();
 assert.deepEqual(actual.events[0],original[1]);
 assert.deepEqual(actual.events.map(e=>e.n),[2,3]);
 assert.equal(actual.eventCounts.transition,2);assert.equal(actual.impactIntegrity.observed,3);
 evidence.reset();assert.deepEqual(evidence.report().events,[]);
});
test('report readers cannot mutate accepted evidence and null contact remains null',()=>{
 const {evidence,match}=fixture();
 match.events=[{n:1,t:20,type:'kick',outcome:'hit',loss:1,contact:{point:[1,2,3]}},{n:2,t:20,type:'climb'}];
 evidence.authority(match);const original=evidence.report('poll');const reader=evidence.report('poll');
 reader.events[0].contact.point[0]=100;reader.events[1].contact={};
 assert.deepEqual(evidence.report('poll'),original);assert.equal(original.events[1].contact,null);
});
