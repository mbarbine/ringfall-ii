// tests/local-replay-session.test.js — Scoped integration of actual tape, library and highlight modules.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalReplayCapture,createLocalReplayPlayback} from '../src/local-replays.js';
import {HighlightDesk,makeHighlightClip} from '../src/highlight-desk.js';
const openLocalReplay=createLocalReplayPlayback;
const openCapture=(options,match)=>createLocalReplayCapture({options,match,desk:new HighlightDesk(),makeClip:makeHighlightClip});
import {REPLAY_RETENTION_MS,replayAvailable,replayDescriptor,rebuildReplayClip} from '../src/replay-tape.js';
import {createReplayLibrary} from '../src/replay-library.js';
const start=10_000,options={ids:['chad','dale'],seed:42,rules:39,intent:'classic'};
function match(o=options){return {version:o.rules,tick:0,serial:0,rng:o.seed,phase:'live',options:{ids:o.ids,seed:o.seed,rules:o.rules},players:o.ids.map((id,slot)=>({id,slot,hp:100,mode:o.intent==='classic'?'ready':'stun'})),events:[],result:null};}
function step(m,commands){
  const c=commands[0];m.tick++;
  if(c.act==='throw'){m.players[1].hp-=8;m.events.push({n:++m.serial,t:m.tick,type:'throw',label:'Observed throw',attacker:0,defender:1,outcome:'hit',loss:8});}
  if(m.tick===180){m.phase='result';m.result={winner:0,method:'Time',tick:180};}
}
function capture(){
  const m=match(),r=openCapture(options,m);
  while(m.phase==='live'){
    const c={act:m.tick===4?'throw':null};assert.equal(r.record(m.tick,c),true);step(m,{0:c});r.observe(m);c.act='kick';
  }
  const tape=r.finish(m,{id:'match-1',now:start});assert(tape);return {m,tape};
}
test('captures one admitted command per tick, preserves initializer-only options and actual highlight marks',async()=>{
  const {m,tape}=capture();assert.equal(tape.options.intent,'classic');assert.deepEqual(tape.changes,[[0,{act:null}],[4,{act:'throw'}],[5,{act:null}]]);assert.equal(tape.through,180);
  assert.deepEqual(tape.highlights.map(x=>[x.tick,x.label]),[[5,'Observed throw'],[180,'Time']]);
  const playback=match(tape.options),p=openLocalReplay(tape,playback,{now:()=>start});
  while(playback.phase==='live'){const t=playback.tick;step(playback,{0:p.command(t)});assert.equal(p.advanced(playback,t),playback.phase==='result');}
  assert.deepEqual(playback,m);
  const clip=await rebuildReplayClip({tape,match:match(tape.options),mark:tape.highlights[0],step,snapshot:structuredClone,now:()=>start,sliceTicks:60,yieldWork:async()=>{}});
  assert.equal(clip.event.label,'Observed throw');assert.equal(clip.frames.at(-1).tick,59);
});
test('capture failure does not authorize saving an incomplete command tape',()=>{
  const m=match(),r=openCapture(options,m);assert(r.record(0,{}));step(m,{0:{}});assert.equal(r.record(2,{}),false);
  while(m.phase==='live')step(m,{0:{}});assert.equal(r.finish(m,{id:'bad',now:start}),null);
  assert.equal(openCapture(options,m),null);
});
test('rejects incorrect opening and terminal state rather than reporting a reproduced outcome',()=>{
  const {tape}=capture();assert.throws(()=>openLocalReplay(tape,match({...options,intent:'different'}),{now:()=>start}),/opening state/);
  const m=match(tape.options),p=openLocalReplay(tape,m,{now:()=>start});
  for(let i=0;i<179;i++){step(m,{0:p.command(i)});p.advanced(m,i);}
  step(m,{0:p.command(179)});m.players[1].hp=99;assert.throws(()=>p.advanced(m,179),/terminal state/);
});
test('enforces original expiry on launch and during playback, not a new deadline on viewing',()=>{
  const {tape}=capture();let now=tape.expiresAt-1;const m=match(tape.options),p=openLocalReplay(tape,m,{now:()=>now});
  step(m,{0:p.command(0)});p.advanced(m,0);now++;
  assert.throws(()=>p.command(1),/retention has expired/);assert.throws(()=>openLocalReplay(tape,match(tape.options),{now:()=>now}),/retention has expired/);
});
test('old demonstration grammar remains playable without a retained-match deadline',()=>{
  const tape={v:39,demo:true,options,changes:[[0,{act:'throw'}],[1,{}]]};const m=match(options),p=openLocalReplay(tape,m,{now:()=>Number.MAX_SAFE_INTEGER});
  while(m.phase==='live'){const t=m.tick;step(m,{0:p.command(t)});p.advanced(m,t);}assert.equal(m.players[1].hp,92);
});
test('real library saves and reopens capture with original expiry; no raw tape retained by a listing',async()=>{
  const {tape}=capture();let now=start;const rows=new Map();
  const store={async put(t){rows.set(t.id,structuredClone(t));return true;},async get(id,n){const t=rows.get(id);if(t&&!replayAvailable(t,n)){rows.delete(id);return null;}return t??null;},async list(n){for(const [id,t] of rows)if(!replayAvailable(t,n))rows.delete(id);return [...rows.values()].map(replayDescriptor);}};
  const config={store,now:()=>now,maxRules:39};assert.deepEqual(await createReplayLibrary(config).save(tape),{durable:true});
  const lib=createReplayLibrary(config),[row]=await lib.list();assert.equal(row.id,tape.id);assert(!Object.hasOwn(row,'changes'));assert(!Object.hasOwn(row,'terminal'));
  const restored=await lib.get(row.id);assert.deepEqual(restored,tape);
  now=start+REPLAY_RETENTION_MS;assert.equal(await lib.get(row.id),null);assert.deepEqual(await lib.list(),[]);assert.equal(rows.size,0);
});
