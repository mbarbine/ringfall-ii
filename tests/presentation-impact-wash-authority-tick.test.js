// tests/presentation-impact-wash-authority-tick.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {selectImpactWash} from '../src/impact-presentation.js';

const players=[{x:1,z:2},{x:-2,z:3}];
const hit={t:20,type:'kick',outcome:'hit',target:1,deck:[-3,4,1.1]};
const land={...hit,type:'throw',deck:[9,9,1.75]};
const wash=(events,tick=24)=>selectImpactWash(events,tick,players);

test('negative authority ticks cannot create an opening flash',()=>{
  assert.equal(wash([{...land,t:-1}],4),null);
});
test('fractional authority ticks cannot create or outrank a real contact',()=>{
  const bad={...land,t:20.5};
  assert.equal(wash([bad]),null);
  assert.deepEqual(wash([hit,bad]),wash([hit]));
  assert.deepEqual(wash([bad,hit]),wash([hit]));
});
test('unsafe authority ticks cannot create a contact at a matching clock',()=>{
  const tick=Number.MAX_SAFE_INTEGER+1;
  assert.equal(wash([{...land,t:tick}],tick),null);
});
test('a fractional probe cannot misidentify the rewind prefix',()=>{
  const future=Array.from({length:256},(_,i)=>({...land,t:25+i}));
  const tape=[hit,...future];
  tape[Math.floor(tape.length/2)]={...land,t:23.5};
  assert.deepEqual(wash(tape),wash([hit]));
});
test('a negative tail cannot obscure the real rewind prefix',()=>{
  const future=Array.from({length:256},(_,i)=>({...land,t:25+i}));
  assert.deepEqual(wash([hit,...future,{...land,t:-1}]),wash([hit]));
});
test('integer receipts and fractional render time keep the authored curve',()=>{
  for(const tick of [20,20.5,24,51.5,52]){
    const age=tick-20;
    assert.deepEqual(wash([land],tick),age>=32?null:{x:9,z:9,height:1.15,amount:Math.min(1,.2+1.75*.46)*Math.min(1,(age+1)/5)*(1-age/32)**2,surface:true});
  }
});
