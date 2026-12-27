// tests/replay-highlight-admission.test.js — Preserve admitted highlight bytes and cancellation boundaries.
import test from 'node:test';
import assert from 'node:assert/strict';
import {captureReplayOrigin,makeReplayTape,rebuildReplayClip,REPLAY_RETENTION_MS} from '../src/replay-tape.js';
const time=1000000,options={ids:['chad','dale'],seed:42};
const create=()=>({version:39,tick:0,serial:0,rng:42,phase:'live',options:{...options,rules:39},players:[{id:'chad',slot:0,hp:100},{id:'dale',slot:1,hp:100}],events:[],result:null});
function step(m,commands){m.tick++;if(commands[0].act==='kick'){m.players[1].hp-=3;m.events.push({n:++m.serial,t:m.tick,type:'kick',label:'Kick'});}if(m.tick===5){m.phase='result';m.result={winner:0,method:'Time',tick:5};}}
function fixture(){const m=create(),origin=captureReplayOrigin(options,m),changes=[[0,{}],[1,{act:'kick'}],[2,{}]];
 for(let i=0;i<5;i++)step(m,{0:i===1?{act:'kick'}:{}});
 const tape=makeReplayTape({id:'highlight-1',origin,changes,match:m,marks:[{start:0,tick:2,end:5,serial:1,kind:'Strike',label:'Kick'}],now:time});
 return {tape,mark:tape.highlights[0],match:create(),step,snapshot:structuredClone,now:()=>time,sliceTicks:1,yieldWork:async()=>{}};
}
test('caller edits during a yield cannot alter admitted commands or trim',async()=>{
 const f=fixture();const clip=await rebuildReplayClip({...f,yieldWork:async()=>{if(f.match.tick===1){f.tape.changes[1][1].act='punch';f.mark.end=2;}}});
 assert.deepEqual(clip.frames.map(x=>x.tick),[0,1,2,3,4,5]);assert.equal(clip.event.label,'Kick');assert.equal(clip.frames.at(-1).players[1].hp,97);
});
test('caller edits cannot extend the original retention deadline across a yield',async()=>{
 const f=fixture();let now=time+REPLAY_RETENTION_MS-1;
 await assert.rejects(rebuildReplayClip({...f,now:()=>now,yieldWork:async()=>{f.tape.createdAt++;f.tape.expiresAt++;now=time+REPLAY_RETENTION_MS;}}),/retention has expired/);
 assert.equal(f.match.tick,1);
});
for(const tick of [2,5])test(`cancellation inside snapshot at tick ${tick} returns no frames and admits no further steps`,async()=>{
 const f=fixture();let active=true;const clip=await rebuildReplayClip({...f,active:()=>active,snapshot:m=>{if(m.tick===tick)active=false;return structuredClone(m);}});
 assert.equal(clip,null);assert.equal(f.match.tick,tick);
});
test('unchanged admitted tape reconstructs the exact bounded frames',async()=>{
 const f=fixture();const clip=await rebuildReplayClip(f);assert.equal(clip.frames.length,6);assert.equal(clip.event.n,1);assert.equal(clip.frames.at(-1).players[1].hp,97);
});
