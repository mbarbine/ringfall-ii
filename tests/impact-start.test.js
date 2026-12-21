// tests/impact-start.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {selectImpactWash} from '../src/impact-presentation.js';
const players=[{x:1,z:2},{x:-2,z:3}];
const entry={n:1,t:20,type:'chain-slam',slot:0,target:1,label:'Chain finish'};
const landed={n:2,t:30,type:'throw',slot:0,target:1,attacker:0,defender:1,outcome:'hit',loss:13,deck:[-3,4,1.4]};
test('chain finish acquisition never creates a landing wash',()=>{
 for(let tick=20;tick<=51;tick++)assert.equal(selectImpactWash([entry],tick,players),null);
});
test('a reversed chain finish cannot produce a phantom impact',()=>{
 assert.equal(selectImpactWash([entry,{n:2,t:24,type:'reversal',slot:1,target:0}],25,players),null);
});
test('the actual throw contact still produces the same timed wash',()=>{
 assert.deepEqual(selectImpactWash([entry,landed],34,players),selectImpactWash([landed],34,players));
 assert.ok(selectImpactWash([landed],34,players).amount>0);
});
test('an earlier legitimate hit is not replaced by a chain announcement',()=>{
 const hit={n:1,t:17,type:'kick',outcome:'hit',defender:1,zone:'leg',impulse:.86};
 assert.deepEqual(selectImpactWash([hit,entry],24,players),selectImpactWash([hit],24,players));
});
