// tests/local-replay-highlight-isolation.test.js — Optional highlight callbacks cannot consume or invalidate a valid recording.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalReplayCapture} from '../src/local-replays.js';
import {REPLAY_RETENTION_MS} from '../src/replay-tape.js';
const now=100000,options={ids:['a','b'],seed:42,rules:39};
const mark={start:0,tick:1,end:2,serial:1,kind:'Strike',label:'Kick'};
function capture(makeClip,rows=[mark]){
  const game={version:39,tick:0,serial:0,rng:42,phase:'live',options,players:[{id:'a',slot:0,hp:100},{id:'b',slot:1,hp:100}],result:null};
  const recorder=createLocalReplayCapture({options,match:game,desk:{rows,observe(){}},makeClip});
  assert(recorder.record(0,{}));assert(recorder.record(1,{}));
  game.tick=2;game.phase='result';game.result={winner:0,method:'Time',tick:2};
  return {recorder,game};
}
test('recursive optional highlight finalization cannot replace the original ID or deadline',()=>{
  let c,nested,called=false;
  c=capture(m=>{if(!called){called=true;nested=c.recorder.finish(c.game,{id:'nested',now:now+100});}return m;});
  const tape=c.recorder.finish(c.game,{id:'outer',now});
  assert.equal(nested,null);assert.equal(tape.id,'outer');assert.equal(tape.expiresAt,now+REPLAY_RETENTION_MS);
});
test('invalid optional highlight bounds cannot discard an otherwise valid command tape',()=>{
  const c=capture(m=>m,[{...mark,end:3},mark]);
  const tape=c.recorder.finish(c.game,{id:'outer',now});
  assert(tape);assert.deepEqual(tape.highlights,[mark]);
});
test('a throwing optional highlight accessor cannot discard the command tape',()=>{
  const c=capture(m=>m,[{...mark,get label(){throw Error('bad highlight');}},mark]);
  const tape=c.recorder.finish(c.game,{id:'outer',now});
  assert(tape);assert.deepEqual(tape.highlights,[mark]);
});
test('ordinary optional highlights remain intact',()=>{
  const c=capture(m=>m);const tape=c.recorder.finish(c.game,{id:'outer',now});
  assert.deepEqual(tape.highlights,[mark]);assert.equal(tape.expiresAt,now+REPLAY_RETENTION_MS);
});
