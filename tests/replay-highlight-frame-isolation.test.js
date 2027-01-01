// tests/replay-highlight-frame-isolation.test.js — Retain one independent frame for each selected tick.
import test from 'node:test';
import assert from 'node:assert/strict';
import {captureReplayOrigin,makeReplayTape,rebuildReplayClip} from '../src/replay-tape.js';
const now=100000,options={ids:['chad','dale'],seed:42,rules:39};
const create=()=>({version:39,tick:0,serial:0,rng:42,phase:'live',options,players:[{id:'chad',slot:0,hp:100},{id:'dale',slot:1,hp:100}],events:[],result:null});
function step(m,{0:command}){
  m.tick++;
  if(command.act==='kick'){m.players[1].hp-=3;m.events.push({n:++m.serial,t:m.tick,type:'kick',label:'Kick'});}
  if(m.tick===4){m.phase='result';m.result={winner:0,method:'Time',tick:4};}
}
function fixture(){
  const terminal=create(),origin=captureReplayOrigin(options,terminal),changes=[[0,{act:'kick'}],[1,{}],[2,{act:'kick'}],[3,{}]];
  for(let i=0;i<4;i++)step(terminal,{0:i%2===0?{act:'kick'}:{}});
  const tape=makeReplayTape({id:'frame-isolation',origin,changes,match:terminal,marks:[{start:0,tick:1,end:2,serial:1,kind:'Strike',label:'Kick'}],now});
  return {tape,mark:tape.highlights[0],match:create(),step,now:()=>now,snapshot:structuredClone,sliceTicks:1,yieldWork:async()=>{}};
}
test('reusable frame builder retains each selected tick independently',async()=>{
  const f=fixture(),scratch={};
  const clip=await rebuildReplayClip({...f,snapshot:m=>Object.assign(scratch,{tick:m.tick,players:m.players})});
  assert.deepEqual(clip.frames.map(m=>m.tick),[0,1,2]);
  assert.deepEqual(clip.frames.map(m=>m.players[1].hp),[100,97,97]);
  assert.equal(f.match.players[1].hp,94);
});
test('nested pose and event values survive later authority steps and caller edits',async()=>{
  const f=fixture(),clip=await rebuildReplayClip({...f,snapshot:m=>({...m})});
  assert.deepEqual(clip.frames.map(m=>m.players[1].hp),[100,97,97]);
  assert.deepEqual(clip.frames.map(m=>m.events.length),[0,1,1]);
  f.match.players[1].hp=0;
  assert.equal(clip.frames.at(-1).players[1].hp,97);
});
for(const [label,snapshot] of [['stale frame',m=>({tick:m.tick-1})],['missing frame',()=>undefined],['future frame',m=>({tick:m.tick+1})]]){
  test(`rejects ${label} instead of publishing a verified-looking clip`,async()=>{
    const f=fixture();await assert.rejects(rebuildReplayClip({...f,snapshot}),/Replay highlight frame/);
  });
}
test('ordinary snapshots preserve exact trim, terminal result and deadline',async()=>{
  const f=fixture(),deadline=f.tape.expiresAt,clip=await rebuildReplayClip(f);
  assert.deepEqual(clip.frames.map(m=>m.tick),[0,1,2]);assert.equal(clip.event.label,'Kick');
  assert.equal(f.match.result.winner,0);assert.equal(f.tape.expiresAt,deadline);
});
