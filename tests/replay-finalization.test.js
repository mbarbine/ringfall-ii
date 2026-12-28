// tests/replay-finalization.test.js — A completed recorder cannot mint a renewed tape.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createReplayRecorder,REPLAY_RETENTION_MS} from '../src/replay-tape.js';
import {createLocalReplayCapture} from '../src/local-replays.js';
const now=100000,options={ids:['a','b'],seed:42,rules:39};
const match=()=>({version:39,tick:0,serial:0,rng:42,phase:'live',options,players:[{id:'a',slot:0,hp:100},{id:'b',slot:1,hp:100}],result:null});
function complete(game){game.tick=1;game.phase='result';game.result={winner:0,method:'Time',tick:1};}
test('completed recorder cannot mint another ID or extend the original deadline',()=>{
  const game=match(),r=createReplayRecorder(options,game);
  assert(r.record(0,{}));complete(game);
  const first=r.finish(game,{id:'first',now});assert(first);
  assert.equal(first.expiresAt,now+REPLAY_RETENTION_MS);
  assert.equal(r.finish(game,{id:'renewed',now:now+REPLAY_RETENTION_MS}),null);
});
test('invalid terminal finalization cannot be retried with a later retention start',()=>{
  const game=match(),r=createReplayRecorder(options,game);
  assert(r.record(0,{}));complete(game);
  assert.equal(r.finish(game,{id:'bad id',now}),null);
  assert.equal(r.finish(game,{id:'recovered',now:now+100}),null);
});
test('local capture cannot republish a completed recording after its deadline',()=>{
  const game=match(),r=createLocalReplayCapture({options,match:game,desk:{rows:[],observe(){}},makeClip:()=>null});
  assert(r.record(0,{}));complete(game);
  assert(r.finish(game,{id:'first',now}));
  assert.equal(r.finish(game,{id:'first',now:now+REPLAY_RETENTION_MS}),null);
});
test('an unfinished request does not consume the legitimate completion',()=>{
  const game=match(),r=createReplayRecorder(options,game);
  assert.equal(r.finish(game,{id:'early',now}),null);
  assert(r.record(0,{}));complete(game);
  assert(r.finish(game,{id:'complete',now}));
});
test('an incomplete terminal recorder cannot accept missing authority after finish',()=>{
  const game=match(),r=createReplayRecorder(options,game);
  assert(r.record(0,{}));game.tick=2;game.phase='result';game.result={winner:0,method:'Time',tick:2};
  assert.equal(r.finish(game,{id:'incomplete',now}),null);
  assert.equal(r.record(1,{}),false);
  assert.equal(r.finish(game,{id:'backfilled',now:now+100}),null);
});
test('terminal recorder without a result cannot later mint a recording',()=>{
  const game=match(),r=createReplayRecorder(options,game);
  assert(r.record(0,{}));game.tick=1;game.phase='result';
  assert.equal(r.finish(game,{id:'missing-result',now}),null);
  complete(game);assert.equal(r.finish(game,{id:'late-result',now:now+100}),null);
});
test('local terminal capture without a result cannot later mint a recording',()=>{
  const game=match();let clipCalls=0;
  const r=createLocalReplayCapture({options,match:game,desk:{rows:[{}],observe(){}},makeClip:()=>{clipCalls++;return null;}});
  assert(r.record(0,{}));game.tick=1;game.phase='result';
  assert.equal(r.finish(game,{id:'missing-result',now}),null);
  complete(game);assert.equal(r.finish(game,{id:'late-result',now:now+100}),null);assert.equal(clipCalls,0);
});
