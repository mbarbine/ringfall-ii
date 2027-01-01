// tests/local-replay-clip-snapshot.test.js — Capture each completed edit independently.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalReplayCapture} from '../src/local-replays.js';
import {REPLAY_RETENTION_MS,replayState} from '../src/replay-tape.js';
const now=100000,options={ids:['a','b'],seed:42,rules:39};
const first={start:0,tick:1,end:3,serial:1,kind:'Strike',label:'Kick'};
const second={start:1,tick:2,end:3,serial:2,kind:'Throw',label:'Throw'};
function complete(makeClip,rows=[first,second]){
  const game={version:39,tick:0,serial:0,rng:42,phase:'live',options,players:[{id:'a',slot:0,hp:100},{id:'b',slot:1,hp:100}],result:null};
  const recorder=createLocalReplayCapture({options,match:game,desk:{rows,observe(){}},makeClip});
  for(let i=0;i<3;i++)assert(recorder.record(i,{}));
  game.tick=3;game.phase='result';game.result={winner:0,method:'Time',tick:3};
  const terminal=replayState(game),tape=recorder.finish(game,{id:'clip-snapshot',now});
  assert(tape);assert.equal(tape.terminal,terminal);assert.equal(tape.expiresAt,now+REPLAY_RETENTION_MS);
  return tape.highlights;
}
test('reusable clip builder scratch objects retain each recorded edit',()=>{
  const scratch={};
  assert.deepEqual(complete(mark=>Object.assign(scratch,mark)),[first,second]);
});
test('later optional work cannot rewrite a completed earlier clip',()=>{
  const clip={...first};
  assert.deepEqual(complete(mark=>{if(mark===first)return clip;clip.label='Changed later';clip.end=99;return mark;}),[first,second]);
});
test('a callback failure after reusing a scratch object preserves the earlier completed clip',()=>{
  const scratch={};
  assert.deepEqual(complete(mark=>{Object.assign(scratch,mark);if(mark===second)throw Error('Unavailable');return scratch;}),[first]);
});
test('ordinary independent clips preserve labels and recorded ordering',()=>{
  assert.deepEqual(complete(mark=>({...mark})),[first,second]);
});
test('irrelevant noncloneable metadata is not retained',()=>{
  assert.deepEqual(complete(mark=>({...mark,preview(){}})),[first,second]);
});
test('unreadable optional metadata does not discard other clips',()=>{
  assert.deepEqual(complete(mark=>mark===first?{...mark,get label(){throw Error('Unavailable');}}:mark),[second]);
});
