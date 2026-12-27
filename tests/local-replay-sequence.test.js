// tests/local-replay-sequence.test.js — Pair admitted commands with verified authority steps.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalReplayPlayback} from '../src/local-replays.js';
import {captureReplayOrigin,makeReplayTape} from '../src/replay-tape.js';
const options={ids:['a','b'],seed:42,rules:39},now=()=>100000;
const match=()=>({version:39,tick:0,serial:0,rng:42,phase:'live',options,players:[{id:'a',slot:0,hp:100},{id:'b',slot:1,hp:100}],result:null});
function finish(m){m.tick=2;m.phase='result';m.result={winner:0,method:'Time',tick:2};return m;}
function session(){const m=match(),origin=captureReplayOrigin(options,m),tape=makeReplayTape({id:'sequence',origin,changes:[[0,{}]],match:finish(m),now:now()});const game=match();return {game,p:createLocalReplayPlayback(tape,game,{now})};}
test('terminal checkpoint without admitted commands cannot report a verified finish',()=>{
  const {p,game}=session();assert.throws(()=>p.advanced(finish(game),1),/sequence/);
});
test('a second command cannot overtake an unverified authority step',()=>{
  const {p,game}=session();p.command(0);game.tick=1;assert.throws(()=>p.command(1),/sequence/);
});
test('the caller cannot substitute a different prior tick',()=>{
  const {p,game}=session();p.command(0);assert.throws(()=>p.advanced(finish(game),1),/sequence/);
});
test('a failed authority checkpoint cannot be retried with rewritten state',()=>{
  const {p,game}=session();p.command(0);game.tick=1;assert.equal(p.advanced(game,0),false);p.command(1);finish(game);game.players[1].hp=99;
  assert.throws(()=>p.advanced(game,1),/terminal state/);game.players[1].hp=100;assert.throws(()=>p.advanced(game,1),/sequence/);
});
test('complete ordered playback accepts the terminal result exactly once',()=>{
  const {p,game}=session();p.command(0);game.tick=1;assert.equal(p.advanced(game,0),false);p.command(1);assert.equal(p.advanced(finish(game),1),true);
  assert.throws(()=>p.advanced(game,1),/sequence/);assert.throws(()=>p.command(2),/sequence/);
});
