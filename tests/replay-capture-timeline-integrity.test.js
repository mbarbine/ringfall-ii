// tests/replay-capture-timeline-integrity.test.js — Keep fallback recording separate from certified capture.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createReplayRecorder} from '../src/replay-tape.js';
const options={ids:['a','b'],seed:42,rules:39};
const match=()=>({version:39,tick:0,serial:0,rng:42,phase:'live',options,players:[{id:'a',slot:0,hp:100},{id:'b',slot:1,hp:100}],result:null});
function captured(){const game=match(),r=createReplayRecorder(options,game);assert(r.record(0,{act:'kick'}));assert(r.record(1,{}));game.tick=2;game.phase='result';game.result={winner:0,method:'Time',tick:2};return {r,game};}
const finish=({r,game})=>r.finish(game,{id:'capture',now:100000});
test('rewriting an exposed command cannot certify a different timeline',()=>{const c=captured();c.r.changes[0][1].act='throw';assert.equal(finish(c),null);});
test('removing an admitted change cannot certify an incomplete timeline',()=>{const c=captured();c.r.changes.pop();assert.equal(finish(c),null);});
test('replacing an exposed row with a valid but different command is rejected',()=>{const c=captured();c.r.changes[0]=[0,{act:'throw'}];assert.equal(finish(c),null);});
test('unchanged fallback timeline still certifies exactly the admitted commands',()=>{const c=captured();assert.deepEqual(finish(c).changes,[[0,{act:'kick'}],[1,{}]]);});
