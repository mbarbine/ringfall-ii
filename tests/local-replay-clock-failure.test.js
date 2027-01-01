// tests/local-replay-clock-failure.test.js — Unavailable retention time retires the private viewer.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalReplayPlayback} from '../src/local-replays.js';
import {captureReplayOrigin,makeReplayTape} from '../src/replay-tape.js';
const start=100000,options={ids:['a','b'],seed:42,rules:39};
const match=()=>({version:39,tick:0,serial:0,rng:42,phase:'live',options,players:[{id:'a',slot:0,hp:100},{id:'b',slot:1,hp:100}],result:null});
function finish(m){m.tick=1;m.phase='result';m.result={winner:0,method:'Time',tick:1};return m;}
function fixture(){const m=match(),origin=captureReplayOrigin(options,m);return makeReplayTape({id:'clock-failure',origin,changes:[[0,{}]],match:finish(m),now:start});}
function clock(){let broken=false,calls=0;return {now(){calls++;if(broken)throw Error('clock unavailable');return start;},break(){broken=true;},restore(){broken=false;},calls:()=>calls};}
test('an unavailable retention clock permanently retires an admitted private viewer',()=>{
  const c=clock(),p=createLocalReplayPlayback(fixture(),match(),{now:c.now});
  c.break();assert.equal(p.expired(),true);c.restore();const calls=c.calls();
  assert.equal(p.expired(),true);assert.throws(()=>p.command(0),/retention has expired/);assert.equal(c.calls(),calls);
});
test('command admission fails closed on a clock fault and cannot resume after recovery',()=>{
  const c=clock(),p=createLocalReplayPlayback(fixture(),match(),{now:c.now});
  c.break();assert.throws(()=>p.command(0),/retention has expired/);c.restore();
  assert.throws(()=>p.command(0),/retention has expired/);
});
test('a clock fault between admitted command and terminal step cannot authorize completion later',()=>{
  const c=clock(),game=match(),p=createLocalReplayPlayback(fixture(),game,{now:c.now});
  p.command(0);finish(game);c.break();assert.throws(()=>p.advanced(game,0),/retention has expired/);
  c.restore();assert.throws(()=>p.advanced(game,0),/retention has expired/);
});
test('initial clock failure rejects admission with the retention error',()=>{
  const c=clock();c.break();assert.throws(()=>createLocalReplayPlayback(fixture(),match(),{now:c.now}),/retention has expired/);
});
test('ordinary private playback remains verified and legacy demos do not read the retention clock',()=>{
  const c=clock(),game=match(),p=createLocalReplayPlayback(fixture(),game,{now:c.now});
  assert.deepEqual(p.command(0),{});assert.equal(p.advanced(finish(game),0),true);
  const demo={v:39,demo:true,options,changes:[[0,{}]]},g=match();c.break();const calls=c.calls();
  const d=createLocalReplayPlayback(demo,g,{now:c.now});assert.equal(d.expired(),false);assert.deepEqual(d.command(0),{});assert.equal(d.advanced(finish(g),0),true);assert.equal(c.calls(),calls);
});
