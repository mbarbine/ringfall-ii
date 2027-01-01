// tests/replay-highlight-snapshot-retention.test.js — Bound private frame processing to the original deadline.
import test from 'node:test';
import assert from 'node:assert/strict';
import {captureReplayOrigin,makeReplayTape,rebuildReplayClip} from '../src/replay-tape.js';
const start=100000,options={ids:['chad','dale'],seed:42,rules:39};
const create=()=>({version:39,tick:0,serial:0,rng:42,phase:'live',options,players:[{id:'chad',slot:0,hp:100},{id:'dale',slot:1,hp:100}],events:[],result:null});
function step(m,{0:command}){
  m.tick++;
  if(command.act==='kick')m.events.push({n:++m.serial,t:m.tick,type:'kick',label:'Kick'});
  if(m.tick===2){m.phase='result';m.result={winner:0,method:'Time',tick:2};}
}
function fixture(){
  const terminal=create(),origin=captureReplayOrigin(options,terminal);
  step(terminal,{0:{act:'kick'}});step(terminal,{0:{}});
  const tape=makeReplayTape({id:'snapshot-retention',origin,changes:[[0,{act:'kick'}],[1,{}]],match:terminal,marks:[{start:0,tick:1,end:1,serial:1,kind:'Strike',label:'Kick'}],now:start});
  let clock=start;return {tape,match:create(),mark:tape.highlights[0],step,now:()=>clock,sliceTicks:1,yieldWork:async()=>{},snapshot:structuredClone,expire:()=>{clock=tape.expiresAt;}};
}
test('expiry inside snapshot prevents cloning private frame fields',async()=>{
  const f=fixture();let reads=0;
  await assert.rejects(rebuildReplayClip({...f,snapshot:m=>{f.expire();return {tick:m.tick,get pose(){reads++;return m.players;}};}}),/retention has expired/);
  assert.equal(reads,0);assert.equal(f.match.tick,0);
});
test('expiry while cloning a frame prevents subsequent private event lookup',async()=>{
  const f=fixture();let reads=0;
  await assert.rejects(rebuildReplayClip({...f,snapshot:m=>{
    if(m.tick!==1)return structuredClone(m);
    const events=m.events;Object.defineProperty(m,'events',{get(){reads++;return events;}});
    return {tick:m.tick,get pose(){f.expire();return m.players;}};
  }}),/retention has expired/);
  assert.equal(reads,0);assert.equal(f.match.tick,1);
});
test('ordinary reconstruction retains exact trim and deadline',async()=>{
  const f=fixture(),deadline=f.tape.expiresAt,clip=await rebuildReplayClip(f);
  assert.deepEqual(clip.frames.map(x=>x.tick),[0,1]);assert.equal(clip.event.label,'Kick');assert.equal(f.match.result.winner,0);assert.equal(f.tape.expiresAt,deadline);
});
