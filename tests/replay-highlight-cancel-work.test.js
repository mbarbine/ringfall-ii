// tests/replay-highlight-cancel-work.test.js — Stop retired reviews before further private processing.
import test from 'node:test';
import assert from 'node:assert/strict';
import {captureReplayOrigin,makeReplayTape,rebuildReplayClip} from '../src/replay-tape.js';
const time=100000,options={ids:['chad','dale'],seed:42,rules:39};
const create=()=>({version:39,tick:0,serial:0,rng:42,phase:'live',options,players:[{id:'chad',slot:0,hp:100},{id:'dale',slot:1,hp:100}],events:[],result:null});
function step(m,{0:command}){
  m.tick++;
  if(command.act==='kick')m.events.push({n:++m.serial,t:m.tick,type:'kick',label:'Kick'});
  if(m.tick===3){m.phase='result';m.result={winner:0,method:'Time',tick:3};}
}
function fixture(){
  const end=create(),origin=captureReplayOrigin(options,end);
  step(end,{0:{act:'kick'}});step(end,{0:{}});step(end,{0:{}});
  const tape=makeReplayTape({id:'cancel-work',origin,changes:[[0,{act:'kick'}],[1,{}]],match:end,marks:[{start:0,tick:1,end:2,serial:1,kind:'Strike',label:'Kick'}],now:time});
  const match=create();let active=true,calls=0,frames=0;
  return {tape,match,mark:tape.highlights[0],step:(...a)=>{calls++;step(...a);},snapshot:m=>{frames++;return structuredClone(m);},active:()=>active,now:()=>time,sliceTicks:1,yieldWork:async()=>{},cancel:()=>{active=false;},calls:()=>calls,frames:()=>frames};
}
test('cancellation while sampling a tick deadline stops before capturing its frame',async()=>{
  const f=fixture();let samples=0;
  const clip=await rebuildReplayClip({...f,now:()=>{if(++samples===2)f.cancel();return time;}});
  assert.equal(clip,null);assert.equal(f.frames(),0);assert.equal(f.calls(),0);
});
test('cancellation at the pre-command deadline stops before executing the next command',async()=>{
  const f=fixture();let samples=0;
  const clip=await rebuildReplayClip({...f,now:()=>{if(++samples===3)f.cancel();return time;}});
  assert.equal(clip,null);assert.equal(f.frames(),1);assert.equal(f.calls(),0);
});
test('cancellation after a yield stops before additional private frames and commands',async()=>{
  const f=fixture();let atOne=0;
  const clip=await rebuildReplayClip({...f,now:()=>{if(f.match.tick===1&&++atOne===1)f.cancel();return time;}});
  assert.equal(clip,null);assert.equal(f.frames(),1);assert.equal(f.calls(),1);
});
test('active reviews still reconstruct the complete recorded result and trim',async()=>{
  const f=fixture(),clip=await rebuildReplayClip(f);
  assert.deepEqual(clip.frames.map(x=>x.tick),[0,1,2]);assert.equal(f.calls(),3);assert.equal(clip.event.label,'Kick');
});
