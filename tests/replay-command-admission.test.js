// tests/replay-command-admission.test.js — Capture one serialized authority command per tick.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createReplayRecorder} from '../src/replay-tape.js';
const options={ids:['a','b'],seed:42,rules:39};
const match=()=>({version:39,tick:0,serial:0,rng:42,phase:'live',options,players:[{id:'a',slot:0,hp:100},{id:'b',slot:1,hp:100}],result:null});
function finish(r,m,tick){m.tick=tick;m.phase='result';m.result={winner:0,method:'Time',tick};return r.finish(m,{id:'captured',now:100000});}
test('budget and timeline use the same single serialized command',()=>{
  const m=match(),r=createReplayRecorder(options,m);let reads=0;
  const command={get act(){return ++reads===1?'kick':'throw';}};
  assert.equal(r.record(0,command),true);
  assert.equal(reads,1);
  assert.deepEqual(finish(r,m,1).changes,[[0,{act:'kick'}]]);
});
test('unchanged packed commands do not create spurious timeline changes',()=>{
  const m=match(),r=createReplayRecorder(options,m);let reads=0;
  const command={get act(){reads++;return 'kick';}};
  assert(r.record(0,command));assert(r.record(1,command));
  assert.equal(reads,2);assert.deepEqual(finish(r,m,2).changes,[[0,{act:'kick'}]]);
});
test('serialized non-object and unsupported modern commands fail immediately',()=>{
  for(const command of [{toJSON:()=>null},{nested:{act:'kick'}},{act:'x'.repeat(121)}]){
    const m=match(),r=createReplayRecorder(options,m);
    assert.equal(r.record(0,command),false);assert.equal(r.record(0,{}),false);
    assert.equal(finish(r,m,1),null);
  }
});
test('capture still rejects a nonmonotonic exposed timeline',()=>{
  const m=match(),r=createReplayRecorder(options,m);
  assert(r.record(0,{}));r.changes.push([10,{}]);
  assert.equal(r.record(1,{act:'kick'}),false);assert.equal(finish(r,m,2),null);
});
