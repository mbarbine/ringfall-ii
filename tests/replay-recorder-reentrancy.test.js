// tests/replay-recorder-reentrancy.test.js — Reject nested capture admission.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createReplayRecorder} from '../src/replay-tape.js';
const options={ids:['a','b'],seed:42,rules:39};
const match=()=>({version:39,tick:0,serial:0,rng:42,phase:'live',options,players:[{id:'a',slot:0,hp:100},{id:'b',slot:1,hp:100}],result:null});
function complete(m,tick){m.tick=tick;m.phase='result';m.result={winner:0,method:'Time',tick};}
const details={id:'capture',now:100000};
test('nested admission cannot advance two ticks for one command',()=>{
  const m=match(),r=createReplayRecorder(options,m);
  assert(r.record(0,{act:'kick'}));
  let nested;
  const outer=r.record(1,{get act(){nested=r.record(1,{act:'kick'});return 'kick';}});
  assert.equal(nested,false);assert.equal(outer,false);
  complete(m,2);assert.equal(r.finish(m,details),null);
});
test('serialization cannot finalize a tape before the admitted command is complete',()=>{
  const m=match(),r=createReplayRecorder(options,m);
  assert(r.record(0,{act:'kick'}));
  let premature;
  const outer=r.record(1,{get act(){complete(m,1);premature=r.finish(m,details);return 'kick';}});
  assert.equal(premature,null);assert.equal(outer,true);
  complete(m,2);assert.equal(r.finish(m,details).through,2);
});
