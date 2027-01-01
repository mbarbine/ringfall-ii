// tests/local-replay-reentrant-advance.test.js — Prevent nested authority verification from publishing progress.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalReplayPlayback} from '../src/local-replays.js';
import {captureReplayOrigin,makeReplayTape} from '../src/replay-tape.js';
const now=100000,options={ids:['a','b'],seed:42,rules:39};
const match=()=>({version:39,tick:0,serial:0,rng:42,phase:'live',options,players:[{id:'a',slot:0,hp:100},{id:'b',slot:1,hp:100}],result:null});
function fixture(){
  const end=match(),origin=captureReplayOrigin(options,end);
  end.tick=2;end.phase='result';end.result={winner:0,method:'Time',tick:2};
  const tape=makeReplayTape({id:'reentrant-viewer',origin,changes:[[0,{}]],match:end,now});
  const game=match(),playback=createLocalReplayPlayback(tape,game,{now:()=>now});
  return {game,playback};
}
for(const operation of ['advanced','command'])test(`caught nested ${operation} cannot publish outer authority progress`,()=>{
  const {game,playback:p}=fixture();p.command(0);game.tick=1;
  let entered=false,nestedError;
  Object.defineProperty(game,'phase',{get(){
    if(!entered){entered=true;try{if(operation==='advanced')p.advanced(game,0);else p.command(1);}catch(error){nestedError=error;}}
    return 'live';
  }});
  assert.throws(()=>p.advanced(game,0),/authority sequence mismatch/);
  assert.match(nestedError?.message??'',/authority sequence mismatch/);
  assert.throws(()=>p.command(1),/authority sequence mismatch/);
});
test('ordinary playback still verifies the recorded terminal outcome',()=>{
  const {game,playback:p}=fixture();assert.deepEqual(p.command(0),{});game.tick=1;
  assert.equal(p.advanced(game,0),false);assert.deepEqual(p.command(1),{});
  game.tick=2;game.phase='result';game.result={winner:0,method:'Time',tick:2};
  assert.equal(p.advanced(game,1),true);assert.throws(()=>p.command(2),/authority sequence mismatch/);
});
