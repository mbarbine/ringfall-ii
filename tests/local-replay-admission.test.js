// tests/local-replay-admission.test.js — Pin the original retention and authority checkpoint.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalReplayPlayback} from '../src/local-replays.js';
import {captureReplayOrigin,makeReplayTape,replayState} from '../src/replay-tape.js';
const start=100000,options={ids:['a','b'],seed:42,rules:39};
const match=()=>({version:39,tick:0,serial:0,rng:42,phase:'live',options,players:[{id:'a',slot:0,hp:100},{id:'b',slot:1,hp:100}],result:null});
function finish(m){m.tick=1;m.phase='result';m.result={winner:0,method:'Time',tick:1};return m;}
function fixture(){const m=match(),origin=captureReplayOrigin(options,m);return makeReplayTape({id:'local-1',origin,changes:[[0,{}]],match:finish(m),now:start});}
test('caller cannot renew an admitted viewer by changing both retention timestamps',()=>{
  const tape=fixture(),deadline=tape.expiresAt;let now=deadline-1;
  const p=createLocalReplayPlayback(tape,match(),{now:()=>now});
  tape.createdAt++;tape.expiresAt++;now=deadline;
  assert.equal(p.expired(),true);assert.throws(()=>p.command(0),/retention has expired/);
});
test('removing the retained schema cannot turn a private viewer into a demo',()=>{
  const tape=fixture(),deadline=tape.expiresAt;let now=deadline-1;
  const p=createLocalReplayPlayback(tape,match(),{now:()=>now});
  delete tape.schema;tape.kind='legacy-replay';now=deadline;
  assert.equal(p.expired(),true);assert.throws(()=>p.command(0),/retention has expired/);
});
test('rewriting terminal and result cannot authorize a different reproduced result',()=>{
  const tape=fixture(),game=match(),p=createLocalReplayPlayback(tape,game,{now:()=>start});
  p.command(0);finish(game);game.result.winner=1;
  tape.terminal=replayState(game);tape.result.winner=1;
  assert.throws(()=>p.advanced(game,0),/terminal state/);
});
test('caller cannot remove the exact terminal checkpoint by relabeling the tape',()=>{
  const tape=fixture(),game=match(),p=createLocalReplayPlayback(tape,game,{now:()=>start});
  p.command(0);finish(game);game.players[1].hp=99;tape.kind='legacy-replay';
  assert.throws(()=>p.advanced(game,0),/terminal state/);
});
test('unchanged private playback and legacy demonstrations retain their original behavior',()=>{
  const tape=fixture(),game=match(),p=createLocalReplayPlayback(tape,game,{now:()=>start});
  assert.deepEqual(p.command(0),{});assert.equal(p.advanced(finish(game),0),true);
  const demo={v:39,demo:true,options,changes:[[0,{}]]},g=match();
  const d=createLocalReplayPlayback(demo,g,{now:()=>Number.MAX_SAFE_INTEGER});
  assert.equal(d.expired(),false);assert.deepEqual(d.command(0),{});assert.equal(d.advanced(finish(g),0),true);
});
