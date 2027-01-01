// tests/replay-highlight-cancel-publication.test.js — Never publish a superseded private review.
import test from 'node:test';
import assert from 'node:assert/strict';
import {captureReplayOrigin,makeReplayTape,rebuildReplayClip} from '../src/replay-tape.js';
const time=100000,options={ids:['chad','dale'],seed:42,rules:39};
const create=()=>({version:39,tick:0,serial:0,rng:42,phase:'live',options,players:[{id:'chad',slot:0,hp:100},{id:'dale',slot:1,hp:100}],events:[],result:null});
function step(m,{0:command}){
  m.tick++;
  if(command.act==='kick'){m.players[1].hp-=3;m.events.push({n:++m.serial,t:m.tick,type:'kick',label:'Kick'});}
  if(m.tick===2){m.phase='result';m.result={winner:0,method:'Time',tick:2};}
}
function fixture(){
  const terminal=create(),origin=captureReplayOrigin(options,terminal);
  step(terminal,{0:{act:'kick'}});step(terminal,{0:{}});
  const tape=makeReplayTape({id:'cancel-review',origin,changes:[[0,{act:'kick'}],[1,{}]],match:terminal,marks:[{start:0,tick:1,end:1,serial:1,kind:'Strike',label:'Kick'}],now:time});
  const match=create();let active=true;
  return {tape,match,mark:tape.highlights[0],step,snapshot:structuredClone,active:()=>active,now:()=>time,sliceTicks:1,yieldWork:async()=>{},cancel:()=>{active=false;}};
}
test('cancellation during the final authority comparison withholds the reconstructed clip',async()=>{
  const f=fixture();
  const clip=await rebuildReplayClip({...f,yieldWork:async()=>{if(f.match.tick===2)Object.defineProperty(f.match,'score',{get(){f.cancel();return undefined;}});}});
  assert.equal(clip,null);
});
test('cancellation during the terminal retention sample withholds the reconstructed clip',async()=>{
  const f=fixture();let terminalSamples=0;
  const clip=await rebuildReplayClip({...f,now:()=>{if(f.match.tick===2&&++terminalSamples===3)f.cancel();return time;}});
  assert.equal(clip,null);
});
test('ordinary cancellation during a cooperative yield still stops reconstruction',async()=>{
  const f=fixture();assert.equal(await rebuildReplayClip({...f,yieldWork:async()=>f.cancel()}),null);
});
test('active review preserves the exact selected ticks and original deadline',async()=>{
  const f=fixture(),deadline=f.tape.expiresAt,clip=await rebuildReplayClip(f);
  assert.deepEqual(clip.frames.map(frame=>frame.tick),[0,1]);assert.equal(clip.event.label,'Kick');assert.equal(f.tape.expiresAt,deadline);
});
