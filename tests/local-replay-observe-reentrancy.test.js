// tests/local-replay-observe-reentrancy.test.js — Keep terminal publication outside unfinished event observation.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalReplayCapture} from '../src/local-replays.js';
import {REPLAY_RETENTION_MS} from '../src/replay-tape.js';
const now=100000,options={ids:['a','b'],seed:42,rules:39};
function fixture(onObserve){
  const game={version:39,tick:0,serial:0,rng:42,phase:'live',options,players:[{id:'a',slot:0,hp:100},{id:'b',slot:1,hp:100}],events:[],result:null};
  const desk={rows:[],observe(tick,events){onObserve?.(capture,game);for(const e of events)this.rows.push({start:0,tick:e.t,serial:e.n,kind:'Strike',label:e.label});}};
  const capture=createLocalReplayCapture({options,match:game,desk,makeClip:(mark,end)=>({...mark,end})});
  assert(capture.record(0,{}));game.tick=1;game.events.push({n:++game.serial,t:1,label:'Kick'});game.phase='result';game.result={winner:0,method:'Time',tick:1};
  return {capture,game,desk,observe:()=>capture.observe(game),finish:()=>capture.finish(game,{id:'original',now})};
}
test('terminal finalization inside an unfinished observation must not consume the tape',()=>{
  let nested;const f=fixture((capture,game)=>{nested=capture.finish(game,{id:'nested',now:now+50});});
  f.observe();assert.equal(nested,null);const tape=f.finish();assert.ok(tape);assert.equal(tape.id,'original');assert.equal(tape.expiresAt,now+REPLAY_RETENTION_MS);assert.equal(tape.highlights.length,1);
});
test('nested observation cannot certify optional marks from a reentrant event history',()=>{
  let calls=0;const f=fixture((capture,game)=>{if(++calls===1)capture.observe(game);});
  f.observe();assert.equal(calls,1);const tape=f.finish();assert.ok(tape);assert.deepEqual(tape.highlights,[]);
});
test('ordinary completed observation preserves the terminal highlight',()=>{
  const f=fixture();f.observe();const tape=f.finish();assert.ok(tape);assert.deepEqual(tape.highlights.map(m=>m.label),['Kick']);assert.equal(tape.expiresAt,now+REPLAY_RETENTION_MS);
});
