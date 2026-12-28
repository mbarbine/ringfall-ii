// tests/replay-terminal-authority-isolation.test.js — Pin terminal authority before optional highlight work.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalReplayCapture} from '../src/local-replays.js';
import {createReplayRecorder,replayState,REPLAY_RETENTION_MS} from '../src/replay-tape.js';
const now=100000,options={ids:['a','b'],seed:42,rules:39};
const mark={start:0,tick:1,end:2,serial:1,kind:'Strike',label:'Kick'};
const match=()=>({version:39,tick:0,serial:0,rng:42,phase:'live',options,players:[{id:'a',slot:0,hp:100},{id:'b',slot:1,hp:100}],result:null});
function complete(r,m){assert(r.record(0,{}));assert(r.record(1,{}));m.tick=2;m.phase='result';m.result={winner:0,method:'Time',tick:2};return replayState(m);}
test('clip callback cannot rewrite the captured terminal outcome',()=>{
 const m=match(),r=createLocalReplayCapture({options,match:m,desk:{rows:[mark]},makeClip:x=>{m.result.winner=1;m.players[0].hp=0;return x;}});
 const expected=complete(r,m),tape=r.finish(m,{id:'capture',now});
 assert.equal(tape.terminal,expected);assert.equal(tape.result.winner,0);assert.deepEqual(tape.highlights,[mark]);assert.equal(tape.expiresAt,now+REPLAY_RETENTION_MS);
});
test('clip callback cannot move the terminal tick or discard an admitted tape',()=>{
 const m=match(),r=createLocalReplayCapture({options,match:m,desk:{rows:[mark]},makeClip:x=>{m.tick=3;return x;}});
 const expected=complete(r,m),tape=r.finish(m,{id:'capture',now});assert(tape);assert.equal(tape.through,2);assert.equal(tape.terminal,expected);assert.deepEqual(tape.highlights,[mark]);
});
test('direct recorder optional mark getters cannot rewrite terminal authority',()=>{
 const m=match(),r=createReplayRecorder(options,m),expected=complete(r,m);
 const tape=r.finish(m,{id:'capture',now,marks:[{...mark,get label(){m.result.winner=1;return 'Kick';}}]});
 assert.equal(tape.terminal,expected);assert.equal(tape.result.winner,0);assert.deepEqual(tape.highlights,[mark]);
});
