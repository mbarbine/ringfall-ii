// tests/presentation-impact-wash-clock.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {selectImpactWash} from '../src/impact-presentation.js';

const players=[{x:1,z:2},{x:-2,z:3}];
const hit={t:0,type:'throw',target:1,deck:[-3,4,1.4]};
const wash=(events,tick=4)=>selectImpactWash(events,tick,players);

test('coercible malformed event clocks cannot emit a recorded landing flash',()=>{
  for(const t of [null,false,true,'0','1','',[],[0],NaN,Infinity,-Infinity,undefined]){
    assert.equal(wash([{...hit,t}]),null,`clock ${String(t)}`);
  }
});
test('coercible malformed presentation clocks cannot emit a recorded landing flash',()=>{
  for(const tick of [null,false,true,'4','',[],[4],NaN,Infinity,-Infinity]){
    assert.equal(wash([hit],tick),null,`clock ${String(tick)}`);
  }
});
test('a malformed stronger contact cannot displace a legitimate same-window hit',()=>{
  const strike={t:0,type:'kick',outcome:'hit',defender:1,zone:'leg',impulse:1.02};
  const malformed={...hit,t:null,deck:[9,9,1.75]};
  assert.deepEqual(wash([strike,malformed]),wash([strike]));
  assert.deepEqual(wash([malformed,strike]),wash([strike]));
});
test('finite ordered live and rewind clocks retain exact authored wash and cutoff',()=>{
  const future=Array.from({length:1000},(_,i)=>({...hit,t:40+i}));
  for(const tick of [0,.5,1,4,15,31,31.5,32,33]){
    const expected=tick>=32?null:{x:-3,z:4,height:1.15,amount:(.2+1.4*.46)*Math.min(1,(tick+1)/5)*(1-tick/32)**2,surface:true};
    assert.deepEqual(wash([hit],tick),expected);
    assert.deepEqual(wash([hit,...future],tick),expected);
  }
});
