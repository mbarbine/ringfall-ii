// tests/replay-playback-admission-isolation.test.js — Keep admitted commands independent of clock callbacks.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalReplayPlayback} from '../src/local-replays.js';
import {captureReplayOrigin,makeReplayTape} from '../src/replay-tape.js';
const time=100000,options={ids:['a','b'],seed:42,rules:39};
const match=()=>({version:39,tick:0,serial:0,rng:42,phase:'live',options:{...options},players:[{id:'a',slot:0,hp:100},{id:'b',slot:1,hp:100}],result:null});
function fixture(){
  const m=match(),origin=captureReplayOrigin(options,m);
  m.tick=2;m.phase='result';m.result={winner:0,method:'Time',tick:2};
  return makeReplayTape({id:'clock-isolation',origin,changes:[[0,{act:'kick'}],[1,{}]],match:m,now:time});
}
test('clock callback cannot rewrite already validated authority commands',()=>{
  const tape=fixture();let first=true;
  const playback=createLocalReplayPlayback(tape,match(),{now:()=>{if(first){first=false;tape.changes[0][1].act='punch';}return time;}});
  assert.deepEqual(playback.command(0),{act:'kick'});
});
test('clock callback cannot inject an unvalidated nested modern command',()=>{
  const tape=fixture();let first=true;
  const playback=createLocalReplayPlayback(tape,match(),{now:()=>{if(first){first=false;tape.changes[0][1]={act:{nested:true}};}return time;}});
  assert.deepEqual(playback.command(0),{act:'kick'});
});
test('clock callback cannot append an unvalidated command row',()=>{
  const tape=fixture();let first=true;
  const playback=createLocalReplayPlayback(tape,match(),{now:()=>{if(first){first=false;tape.changes.splice(1,1,[1,{act:'slam'}]);}return time;}});
  const game=match();assert.deepEqual(playback.command(0),{act:'kick'});game.tick=1;assert.equal(playback.advanced(game,0),false);assert.deepEqual(playback.command(1),{});
});

// The time source must not grant nested authority before its outer sample resolves.
for(const operation of ['command','advanced','expired'])test(`reentrant clock ${operation} cannot bypass retention`,()=>{
  const tape=fixture(),game=match();let playback,armed=false,nested;
  const now=()=>{
    if(!armed)return time;
    armed=false;
    try{nested=operation==='command'?playback.command(0):operation==='advanced'?playback.advanced(game,0):playback.expired();}catch{}
    return tape.expiresAt;
  };
  playback=createLocalReplayPlayback(tape,game,{now});
  if(operation==='advanced'){playback.command(0);game.tick=1;}
  armed=true;
  assert.equal(playback.expired(),true);
  assert.equal(nested,operation==='expired'?true:undefined);
  assert.throws(()=>playback.command(0),/retention has expired/);
});
