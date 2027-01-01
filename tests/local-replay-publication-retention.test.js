// tests/local-replay-publication-retention.test.js — Preserve the original deadline at viewer publication boundaries.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalReplayPlayback} from '../src/local-replays.js';
import {captureReplayOrigin,makeReplayTape} from '../src/replay-tape.js';
const start=100000,options={ids:['a','b'],seed:42,rules:39};
const match=()=>({version:39,tick:0,serial:0,rng:42,phase:'live',options,players:[{id:'a',slot:0,hp:100},{id:'b',slot:1,hp:100}],result:null});
function fixture(){
  const end=match(),origin=captureReplayOrigin(options,end);
  end.tick=2;end.phase='result';end.result={winner:0,method:'Time',tick:2};
  const tape=makeReplayTape({id:'viewer-publication',origin,changes:[[0,{}]],match:end,now:start});
  const game=match();let at=tape.expiresAt-1,broken=false;
  const now=()=>{if(broken)throw Error('clock unavailable');return at;};
  const cross=mode=>{if(mode==='expiry')at=tape.expiresAt;else broken=true;};
  return {tape,game,now,cross,restore(){at=tape.expiresAt-1;broken=false;}};
}
for(const mode of ['expiry','clock fault']){
  test(`opening authority comparison cannot admit private playback after ${mode}`,()=>{
    const f=fixture();Object.defineProperty(f.game,'score',{get(){f.cross(mode);return undefined;}});
    assert.throws(()=>createLocalReplayPlayback(f.tape,f.game,{now:f.now}),/retention has expired/);
  });
  test(`nonterminal authority verification cannot publish private progress after ${mode}`,()=>{
    const f=fixture(),p=createLocalReplayPlayback(f.tape,f.game,{now:f.now});
    p.command(0);f.game.tick=1;
    Object.defineProperty(f.game,'phase',{get(){f.cross(mode);return 'live';}});
    assert.throws(()=>p.advanced(f.game,0),/retention has expired/);
    f.restore();assert.equal(p.expired(),true);assert.throws(()=>p.command(1),/retention has expired/);
  });
}
test('a live deadline permits ordinary consecutive steps and exact terminal verification',()=>{
  const f=fixture(),p=createLocalReplayPlayback(f.tape,f.game,{now:f.now});
  assert.deepEqual(p.command(0),{});f.game.tick=1;assert.equal(p.advanced(f.game,0),false);
  assert.deepEqual(p.command(1),{});f.game.tick=2;f.game.phase='result';f.game.result={winner:0,method:'Time',tick:2};
  assert.equal(p.advanced(f.game,1),true);
});
