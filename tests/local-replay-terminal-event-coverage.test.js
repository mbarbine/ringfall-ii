// tests/local-replay-terminal-event-coverage.test.js — Admit highlights only from complete observed event history.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalReplayCapture} from '../src/local-replays.js';
import {REPLAY_RETENTION_MS,replayState} from '../src/replay-tape.js';
const now=100000,options={ids:['a','b'],seed:42,rules:39};
function fixture(){
  const game={version:39,tick:0,serial:0,rng:42,phase:'live',options,players:[{id:'a',slot:0,hp:100},{id:'b',slot:1,hp:100}],events:[],result:null};
  const desk={rows:[],observe(tick,events){for(const event of events)this.rows.push({start:0,tick:event.t,serial:event.n,kind:'Strike',label:event.label});}};
  let clipCalls=0;
  const capture=createLocalReplayCapture({options,match:game,desk,makeClip:(mark,end)=>{clipCalls++;return {...mark,end};}});
  function step({event,observe=true,terminal=false}={}){
    assert(capture.record(game.tick,{}));game.tick++;
    if(event)game.events.push({n:++game.serial,t:game.tick,label:event});
    if(terminal){game.phase='result';game.result={winner:0,method:'Time',tick:game.tick};}
    if(observe)capture.observe(game);
  }
  function finish(){const terminal=replayState(game),tape=capture.finish(game,{id:'event-coverage',now});assert(tape);assert.equal(tape.terminal,terminal);assert.equal(tape.expiresAt,now+REPLAY_RETENTION_MS);return tape;}
  return {game,desk,step,finish,clipCalls:()=>clipCalls};
}
test('a missed terminal event cannot publish an incomplete highlight selection',()=>{
  const f=fixture();f.step({event:'Kick'});f.step({event:'Finish',observe:false,terminal:true});
  assert.deepEqual(f.finish().highlights,[]);assert.equal(f.clipCalls(),0);
});
test('an unobserved intermediate event before finalization cannot publish stale marks',()=>{
  const f=fixture();f.step({event:'Kick'});f.step({event:'Throw',observe:false});f.step({terminal:true,observe:false});
  assert.deepEqual(f.finish().highlights,[]);assert.equal(f.clipCalls(),0);
});
test('a terminal event serial that regresses below observed coverage cannot certify marks',()=>{
  const f=fixture();f.step({event:'Kick'});f.step({terminal:true,observe:false});f.game.serial=0;
  assert.deepEqual(f.finish().highlights,[]);assert.equal(f.clipCalls(),0);
});
test('a complete observed event history preserves normal highlights and authority',()=>{
  const f=fixture();f.step({event:'Kick'});f.step({event:'Finish',terminal:true});
  assert.deepEqual(f.finish().highlights.map(x=>x.label),['Kick','Finish']);assert.equal(f.clipCalls(),2);
});
test('an unchanged event serial permits an ordinary finish without a new event',()=>{
  const f=fixture();f.step({event:'Kick'});f.step({terminal:true,observe:false});
  assert.deepEqual(f.finish().highlights.map(x=>x.label),['Kick']);assert.equal(f.clipCalls(),1);
});
