// tests/replay-fallback-terminal-integrity.test.js — Pin terminal authority before inspecting mutable fallback data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createReplayRecorder,REPLAY_RETENTION_MS} from '../src/replay-tape.js';
const options={ids:['a','b'],seed:42,rules:39},now=100000;
function fixture(){
  const match={version:39,tick:0,serial:0,rng:42,phase:'live',options,players:[{id:'a',slot:0,hp:100},{id:'b',slot:1,hp:100}],result:null};
  const recorder=createReplayRecorder(options,match);
  assert(recorder.record(0,{act:'kick'}));assert(recorder.record(1,{}));
  match.tick=2;match.phase='result';match.result={winner:0,method:'Time',tick:2};
  return {match,recorder,finish:()=>recorder.finish(match,{id:'fallback',now})};
}
test('fallback serialization hooks cannot rewrite the certified terminal outcome',()=>{
  const f=fixture();let called=0;
  Object.defineProperty(f.recorder.changes,'toJSON',{value(){called++;f.match.result.winner=1;return [[0,{act:'kick'}],[1,{}]];}});
  const tape=f.finish();assert.equal(called,0);assert.equal(tape.result.winner,0);
  assert.equal(JSON.parse(tape.terminal).result.winner,0);assert.equal(tape.expiresAt,now+REPLAY_RETENTION_MS);
});
test('serialization hooks cannot conceal a changed fallback command',()=>{
  const f=fixture();f.recorder.changes[0][1].act='throw';
  Object.defineProperty(f.recorder.changes,'toJSON',{value:()=>[[0,{act:'kick'}],[1,{}]]});
  assert.equal(f.finish(),null);
});
test('fallback accessor side effects cannot alter the captured terminal state',()=>{
  const f=fixture();Object.defineProperty(f.recorder.changes[0][1],'act',{enumerable:true,get(){f.match.players[1].hp=1;return 'kick';}});
  const tape=f.finish();assert.equal(JSON.parse(tape.terminal).players[1].hp,100);
});
test('ordinary unchanged fallback data still yields an exact, nonrenewing tape',()=>{
  const f=fixture(),tape=f.finish();assert.deepEqual(tape.changes,[[0,{act:'kick'}],[1,{}]]);
  assert.equal(tape.expiresAt,now+REPLAY_RETENTION_MS);assert.equal(f.finish(),null);
});
