// tests/local-replays.test.js — Exercise the match-loop capture/playback boundary.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalReplayCapture,createLocalReplayPlayback} from '../src/local-replays.js';
import {REPLAY_RETENTION_MS,rebuildReplayClip} from '../src/replay-tape.js';
import {createReplayLibrary} from '../src/replay-library.js';
const options={ids:['chad','dale'],seed:23,rules:39,intent:'classic'};
const start=100000;
function createMatch(o){return {version:o.rules,tick:0,serial:0,rng:o.seed,phase:'live',options:{ids:o.ids,seed:o.seed,rules:o.rules},score:[0,0],players:o.ids.map((id,slot)=>({id,slot,x:slot,z:0,hp:100,stamina:50,mode:o.intent==='classic'?'ready':'other'})),events:[],result:null};}
function step(m,commands){
  const cmd=commands[0];m.tick++;
  if(cmd.act==='kick'){m.players[1].hp-=5;m.events.push({n:++m.serial,t:m.tick,type:'kick',label:'Kick'});}
  if(m.tick===6){m.phase='result';m.result={winner:0,method:'Time',tick:6};}
}
function desk(){return {rows:[],calls:0,observe(tick,events){this.calls++;for(const e of events)this.rows.push({start:Math.max(0,tick-2),tick:e.t,kind:'Strike',label:e.label,serial:e.n});}};}
const makeClip=(mark,tick)=>({...mark,end:Math.min(tick,mark.tick+3)});
function capture(){
  const m=createMatch(options),d=desk(),session=createLocalReplayCapture({options,match:m,desk:d,makeClip});
  while(m.phase==='live'){
    const command={act:m.tick===1?'kick':null,x:0};
    assert(session.record(m.tick,command));step(m,{0:command});session.observe(m);command.act='punch';
  }
  return {m,d,tape:session.finish(m,{id:'local-1',now:start})};
}
test('the match-loop bridge records admitted commands, observes actual events and replays the terminal state',()=>{
  const {m,d,tape}=capture();assert.equal(tape.options.intent,'classic');assert.equal(d.calls,2);
  assert.deepEqual(tape.changes,[[0,{act:null,x:0}],[1,{act:'kick',x:0}],[2,{act:null,x:0}]]);
  assert.deepEqual(tape.highlights,[{start:0,tick:2,end:5,serial:1,kind:'Strike',label:'Kick'}]);
  const game=createMatch(tape.options),play=createLocalReplayPlayback(tape,game,{now:()=>start});
  while(game.phase==='live'){const before=game.tick;step(game,{0:play.command(before)});assert.equal(play.advanced(game,before),game.phase==='result');}
  assert.deepEqual(game,m);
});
test('replay playback refuses a different opening and detects a changed terminal state',()=>{
  const {tape}=capture();assert.throws(()=>createLocalReplayPlayback(tape,createMatch({...tape.options,intent:'changed'}),{now:()=>start}),/opening state/);
  const game=createMatch(tape.options),play=createLocalReplayPlayback(tape,game,{now:()=>start});
  for(let tick=0;tick<6;tick++){step(game,{0:play.command(tick)});if(tick<5)play.advanced(game,tick);}
  game.players[1].hp++;assert.throws(()=>play.advanced(game,5),/terminal state/);
});
test('expiry is checked at admission and after each replay authority step, including an already-open viewer',()=>{
  const {tape}=capture();let now=tape.expiresAt-1;
  const game=createMatch(tape.options),play=createLocalReplayPlayback(tape,game,{now:()=>now});
  step(game,{0:play.command(0)});now++;
  assert(play.expired());assert.throws(()=>play.advanced(game,0),/expired/);assert.throws(()=>play.command(1),/expired/);
  assert.throws(()=>createLocalReplayPlayback(tape,createMatch(tape.options),{now:()=>now}),/expired/);
});
test('capture gaps never become a completed tape, and missing events never become invented highlight marks',()=>{
  const a=createMatch(options),captureA=createLocalReplayCapture({options,match:a,desk:desk(),makeClip});
  assert(captureA.record(0,{}));step(a,{0:{}});assert(!captureA.record(2,{}));
  while(a.phase==='live')step(a,{0:{}});assert.equal(captureA.finish(a,{id:'gap',now:start}),null);
  const b=createMatch(options),captureB=createLocalReplayCapture({options,match:b,desk:desk(),makeClip});
  while(b.phase==='live'){const command={act:b.tick===1?'kick':null};captureB.record(b.tick,command);step(b,{0:command});if(b.tick===2)b.events=[];captureB.observe(b);}
  const tape=captureB.finish(b,{id:'missing-event',now:start});assert(tape);assert.deepEqual(tape.highlights,[]);
});
test('optional recorder and highlight faults do not interrupt a legitimate live result',()=>{
  const m=createMatch(options);m.tick=1;assert.equal(createLocalReplayCapture({options,match:m,desk:desk(),makeClip}),null);
  const n=createMatch(options),badDesk={rows:[],observe(){throw Error('observer failed');}},c=createLocalReplayCapture({options,match:n,desk:badDesk,makeClip});
  while(n.phase==='live'){const command={act:'kick'};assert(c.record(n.tick,command));step(n,{0:command});c.observe(n);}
  assert.deepEqual(c.finish(n,{id:'optional',now:start}).highlights,[]);
});
test('legacy demonstration commands remain playable without pretending to have a terminal checkpoint',()=>{
  const tape={v:39,options,changes:[[0,{}],[1,{act:'kick'}],[2,{}]],demo:true},game=createMatch(options),play=createLocalReplayPlayback(tape,game,{now:()=>start+REPLAY_RETENTION_MS});
  while(game.phase==='live'){const t=game.tick;step(game,{0:play.command(t)});play.advanced(game,t);}
  assert.equal(game.players[1].hp,95);assert(!play.expired());
});
test('a completed tape can be retrieved after saving and reconstruct a real observed mark, then expires without renewal',async()=>{
  const {tape}=capture();let now=start;
  const denied=async()=>{throw Error('unavailable');},library=createReplayLibrary({store:{put:denied,get:denied,list:denied},now:()=>now,maxRules:39});
  assert.deepEqual(await library.save(tape),{durable:false});const loaded=await library.get(tape.id);assert.equal(loaded.id,tape.id);
  const clip=await rebuildReplayClip({tape:loaded,match:createMatch(loaded.options),mark:loaded.highlights[0],step,snapshot:m=>structuredClone(m),now:()=>now});
  assert.equal(clip.event.n,1);assert.deepEqual(clip.frames.map(f=>f.tick),[0,1,2,3,4,5]);
  now=tape.expiresAt;assert.equal(await library.get(tape.id),null);assert.deepEqual(await library.list(),[]);
});


test('an open retained playback cannot revive after observing its deadline',()=>{
  const {tape}=capture();let now=tape.expiresAt-1;
  const game=createMatch(tape.options),play=createLocalReplayPlayback(tape,game,{now:()=>now});
  step(game,{0:play.command(0)});play.advanced(game,0);
  now=tape.expiresAt;assert(play.expired());
  now=tape.expiresAt-1;assert(play.expired());
  assert.throws(()=>play.command(1),/retention has expired/);assert.equal(game.tick,1);
});
