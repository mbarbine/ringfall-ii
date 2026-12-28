// tests/replay-highlight-terminal.test.js — Verify the result after an early highlight without retaining extra frames.
import test from 'node:test';
import assert from 'node:assert/strict';
import {captureReplayOrigin,makeReplayTape,rebuildReplayClip} from '../src/replay-tape.js';
const time=1000000,options={ids:['chad','dale'],seed:42};
const create=()=>({version:39,tick:0,serial:0,rng:42,phase:'live',options:{...options,rules:39},players:[{id:'chad',slot:0,hp:100},{id:'dale',slot:1,hp:100}],events:[],result:null});
function step(m,{0:command}){m.tick++;if(command.act==='kick'){m.players[1].hp-=3;m.events.push({n:++m.serial,t:m.tick,type:'kick',label:'Kick'});}if(m.tick===6){m.phase='result';m.result={winner:0,method:'Time',tick:6};}}
function fixture(){
  const m=create(),origin=captureReplayOrigin(options,m),changes=[[0,{act:'kick'}],[1,{}],[4,{act:'kick'}],[5,{}]];
  for(let i=0;i<6;i++)step(m,{0:i===0||i===4?{act:'kick'}:{}});
  const tape=makeReplayTape({id:'early-clip',origin,changes,match:m,marks:[{start:0,tick:1,end:2,serial:1,kind:'Strike',label:'Kick'}],now:time});
  return {tape,mark:tape.highlights[0],match:create(),step,snapshot:structuredClone,now:()=>time,sliceTicks:1,yieldWork:async()=>{}};
}
test('early highlight verifies the terminal result but keeps only the requested frames',async()=>{
  const f=fixture(),clip=await rebuildReplayClip(f);
  assert.deepEqual(clip.frames.map(x=>x.tick),[0,1,2]);assert.equal(f.match.tick,6);assert.equal(f.match.players[1].hp,94);
});
test('a divergent command after the clip cannot publish frames',async()=>{
  const f=fixture();f.tape.changes[2][1].act='miss';
  await assert.rejects(rebuildReplayClip(f),/terminal state/);
});
test('cancellation during the verification suffix returns no clip',async()=>{
  const f=fixture();let active=true;
  const clip=await rebuildReplayClip({...f,active:()=>active,yieldWork:async()=>{if(f.match.tick===4)active=false;}});
  assert.equal(clip,null);assert.equal(f.match.tick,4);
});
test('expiry during the verification suffix returns no clip',async()=>{
  const f=fixture();let now=time;
  await assert.rejects(rebuildReplayClip({...f,now:()=>now,yieldWork:async()=>{if(f.match.tick===4)now=f.tape.expiresAt;}}),/retention has expired/);
  assert.equal(f.match.tick,4);
});
