// tests/replay-highlight-authority-boundary.test.js — Keep authority sequencing intact across clip callbacks.
import test from 'node:test';
import assert from 'node:assert/strict';
import {captureReplayOrigin,makeReplayTape,rebuildReplayClip} from '../src/replay-tape.js';
const time=1000000,options={ids:['chad','dale'],seed:42};
const create=()=>({version:39,tick:0,serial:0,rng:42,phase:'live',options:{...options,rules:39},players:[{id:'chad',slot:0,hp:100},{id:'dale',slot:1,hp:100}],events:[],result:null});
function step(m,{0:command}){m.tick++;if(command.act==='kick'){m.players[1].hp-=3;m.events.push({n:++m.serial,t:m.tick,type:'kick',label:'Kick'});}if(m.tick===6){m.phase='result';m.result={winner:0,method:'Time',tick:6};}}
function fixture(){
  const terminal=create(),origin=captureReplayOrigin(options,terminal),changes=[[0,{act:'kick'}],[1,{}]];
  for(let i=0;i<6;i++)step(terminal,{0:i===0?{act:'kick'}:{}});
  const tape=makeReplayTape({id:'authority-boundary',origin,changes,match:terminal,marks:[{start:0,tick:1,end:6,serial:1,kind:'Strike',label:'Kick'}],now:time});
  return {tape,mark:tape.highlights[0],match:create(),step,snapshot:structuredClone,now:()=>time,sliceTicks:1,yieldWork:async()=>{},terminal};
}
test('a yield cannot substitute a terminal state and skip unexecuted commands',async()=>{
  const f=fixture();await assert.rejects(rebuildReplayClip({...f,yieldWork:async()=>{if(f.match.tick===1)Object.assign(f.match,structuredClone(f.terminal));}}),/authority sequence/);
});
test('a snapshot cannot advance the authority outside the command step',async()=>{
  const f=fixture();await assert.rejects(rebuildReplayClip({...f,snapshot:m=>{if(m.tick===2)Object.assign(m,structuredClone(f.terminal));return structuredClone(m);}}),/authority sequence/);
});
test('terminal state modified during the final yield cannot be published',async()=>{
  const f=fixture();await assert.rejects(rebuildReplayClip({...f,yieldWork:async()=>{if(f.match.tick===6)f.match.players[1].hp=100;}}),/terminal state/);
});
test('terminal state modified by the final snapshot cannot be published',async()=>{
  const f=fixture();await assert.rejects(rebuildReplayClip({...f,snapshot:m=>{if(m.tick===6)m.result.winner=1;return structuredClone(m);}}),/terminal state/);
});
test('normal callbacks retain every selected frame and reproduce the terminal authority',async()=>{
  const f=fixture(),clip=await rebuildReplayClip(f);assert.deepEqual(clip.frames.map(m=>m.tick),[0,1,2,3,4,5,6]);assert.deepEqual(f.match,f.terminal);
});
