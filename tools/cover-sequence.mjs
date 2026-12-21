// tools/cover-sequence.mjs
import assert from 'node:assert/strict';
import {cornerSequence} from './corner-sequence.mjs';
import {canCover} from '../src/simulation.js';
import {breakoutCue} from '../src/struggle.js';
import {enteringCover} from '../src/pin.js';
import {contextualChoice} from '../src/context-command.js';

export function coverSequence(result,{slot=0,venue='dome',act='action',sample}={}){
 const late=result==='pinfall'||result==='late escape';
 return cornerSequence({slot,venue,late,finish({m,a,b,tick}){
  const frames=[],ticks=[];
  function snap(){
   if(sample && ticks.at(-1)!==m.tick){frames.push(sample(m));ticks.push(m.tick)}
  }
  while(a.mode==='stun'&&a.age<60)tick();
  assert.ok(canCover(m,a,b));
  snap();
  tick({act});
  assert.ok(enteringCover(m.pin));
  const start=m.tick;
  while(enteringCover(m.pin)&&m.tick-start<120){
   assert.equal(breakoutCue(m,b),undefined);
   assert.equal(contextualChoice(m,b,a,{act:'action'}).word,'Wait');
   if(m.pin.entry%8===0)snap();
   tick();
  }
  assert.equal(m.pin.age,0);
  assert.equal(m.events.at(-1).type,'cover');
  const secured=m.tick;
  snap();
  let taps=0;
  while(m.pin&&m.tick-secured<181){
   const age=m.pin.age,cue=breakoutCue(m,b);
   assert.ok(cue);
   const tap=result==='escape'&&age>=38&&age%4===2 ||
    result==='late escape'&&age>=121&&age%4===1;
   if(tap){
    const before=cue.points;
    tick({}, {act:'kick'});
    taps++;
    assert.equal(b.inputFeedback.status,'started');
    assert.equal(b.inputFeedback.points,Math.min(cue.need,before+(cue.beat?2:1)));
    if(m.pin)assert.equal(breakoutCue(m,b).beat,false);
   }else tick();
   if((age+1)%15===0||tap)snap();
  }
  assert.ok(!m.pin);
  const counts=m.events.filter(e=>e.type==='count');
  const expected=result==='pinfall'?3:result==='escape'?0:2;
  assert.deepEqual(counts.map(e=>[e.label,e.t-secured]),Array.from({length:expected},(_,i)=>[String(i+1),60*(i+1)]));
  const t=m.tick;
  snap();
  if(result==='pinfall'){
   assert.deepEqual(m.result,{winner:slot,method:'Pinfall',tick:t});
   assert.equal(t-secured,180);
  }else{
   assert.ok(!m.result);
   assert.equal(m.events.at(-1).type,expected?'near-fall':'escape');
   assert.equal(m.events.at(-1).label.includes('Reserve'),result==='reserve');
   assert.equal(taps>0,result!=='reserve');
   assert.deepEqual([a.mode,b.mode],['peel','kickout']);
   for(let i=1;i<=36;i++){tick();if(i%6===0)snap()}
   assert.deepEqual([a.mode,b.mode],['ready','ready']);
  }
  return {id:'cover',family:'Pinfall',context:'Input fixture',frames,ticks,input:{act},
   impact:[{outcome:result,t}],counts:counts.map(e=>e.t),secured};
 }});
}
