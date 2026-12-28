// tests/local-replay-clip-callback.test.js — Isolate individual optional clip failures.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalReplayCapture} from '../src/local-replays.js';
import {REPLAY_RETENTION_MS} from '../src/replay-tape.js';
const now=100000,options={ids:['a','b'],seed:42,rules:39};
const first={start:0,tick:1,end:3,serial:1,kind:'Strike',label:'Kick'};
const second={start:1,tick:2,end:3,serial:2,kind:'Throw',label:'Throw'};
function fixture(rows,makeClip){
 const game={version:39,tick:0,serial:0,rng:42,phase:'live',options,players:[{id:'a',slot:0,hp:100},{id:'b',slot:1,hp:100}],result:null};
 const capture=createLocalReplayCapture({options,match:game,desk:{rows,observe(){}},makeClip});
 return {capture,game,complete(){for(let i=0;i<3;i++)assert(capture.record(i,{}));game.tick=3;game.phase='result';game.result={winner:0,method:'Time',tick:3};}};
}
test('one failed clip callback preserves the other observed marks',()=>{
 const bad={...first,label:'bad'},f=fixture([first,bad,second],mark=>{if(mark===bad)throw Error('clip unavailable');return mark;});
 f.complete();const tape=f.capture.finish(f.game,{id:'first',now});assert.deepEqual(tape.highlights,[first,second]);assert.equal(tape.expiresAt,now+REPLAY_RETENTION_MS);
});
test('finalization callbacks cannot inject new marks into the current selection',()=>{
 const rows=[first,second],f=fixture(rows,mark=>{if(mark===first)rows[1]={...second,label:'replacement'};return mark;});
 f.complete();assert.deepEqual(f.capture.finish(f.game,{id:'first',now}).highlights,[first,second]);
});
test('a premature finish does not invoke optional clip callbacks or consume the recording',()=>{
 let calls=0;const f=fixture([first],mark=>{calls++;return mark;});
 assert.equal(f.capture.finish(f.game,{id:'early',now}),null);assert.equal(calls,0);
 f.complete();assert(f.capture.finish(f.game,{id:'finished',now}));assert.equal(calls,1);
});
test('normal clip callbacks keep the observed selection and original deadline',()=>{
 const f=fixture([first,second],mark=>mark);f.complete();const tape=f.capture.finish(f.game,{id:'first',now});assert.deepEqual(tape.highlights,[first,second]);assert.equal(tape.expiresAt,now+REPLAY_RETENTION_MS);
});
test('terminal capture runs optional callbacks only once, including after a failed finalization',()=>{
 for(const id of ['complete','bad id']){
  let calls=0;const f=fixture([first],mark=>{calls++;return mark;});f.complete();
  const tape=f.capture.finish(f.game,{id,now});assert.equal(Boolean(tape),id==='complete');
  assert.equal(f.capture.finish(f.game,{id:'retry',now:now+100}),null);assert.equal(calls,1);
 }
});
test('a terminal capture with missing commands cannot be repaired with a later retention start',()=>{
 const f=fixture([first],mark=>mark);assert(f.capture.record(0,{}));
 f.game.tick=3;f.game.phase='result';f.game.result={winner:0,method:'Time',tick:3};
 assert.equal(f.capture.finish(f.game,{id:'incomplete',now}),null);
 assert.equal(f.capture.record(1,{}),false);assert.equal(f.capture.record(2,{}),false);
 assert.equal(f.capture.finish(f.game,{id:'renewed',now:now+100}),null);
});
test('optional clip callbacks cannot admit additional commands into a terminal capture',()=>{
 let nested;const f=fixture([first],mark=>{nested=f.capture.record(2,{});return mark;});
 assert(f.capture.record(0,{}));assert(f.capture.record(1,{}));
 f.game.tick=3;f.game.phase='result';f.game.result={winner:0,method:'Time',tick:3};
 assert.equal(f.capture.finish(f.game,{id:'terminal',now}),null);assert.equal(nested,false);
});
test('a finalization attempted during command serialization does not consume legitimate completion',()=>{
 const f=fixture([first],mark=>mark);assert(f.capture.record(0,{}));let early;
 assert(f.capture.record(1,{get act(){f.game.tick=1;f.game.phase='result';f.game.result={winner:0,method:'Time',tick:1};early=f.capture.finish(f.game,{id:'early',now});return 'kick';}}));
 assert.equal(early,null);assert(f.capture.record(2,{}));f.game.tick=3;f.game.result.tick=3;
 assert(f.capture.finish(f.game,{id:'complete',now}));
});
