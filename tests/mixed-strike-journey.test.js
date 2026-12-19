// tests/mixed-strike-journey.test.js
// Qualification fixture: real authority, not a synthetic queue or pose.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch,step} from '../src/simulation.js';
const terminal=new Set(['started','rejected','canceled','expired']);
const strings=[
 ['punch','kick','punch','kick'],
 ['punch','kick','headbutt','kick'],
 ['punch','punch','headbutt','kick'],
 ['punch','punch','punch','kick','punch','kick']
];
for(const seat of [0,1])for(const [index,actions] of strings.entries())for(const spacing of [3,6,9,15]){
 test(`deliberate mixed strike string ${index+1}, seat ${seat}, spacing ${spacing} ticks`,()=>{
  const options={rules:39,ids:['chad','dale'],seed:39,closeStart:true},m=createMatch(options),copy=createMatch(options);
  const f=m.players[seat],p=m.players[1-seat],tape=[],closed=new Map(),starts=new Set();
  const play=(input={})=>{
   const packet={[seat]:input,[1-seat]:{guard:true}};
   tape.push(structuredClone(packet));step(m,packet);
   for(const r of f.inputReceipts??[])if(terminal.has(r.status)&&r.pressId!=null){
    const old=closed.get(r.pressId);
    if(old)assert.equal(old.seq,r.seq,'terminal receipt changed');
    else closed.set(r.pressId,r);
   }
  };
  for(let n=0;n<20;n++)play();
  for(let n=0;n<480&&!m.result;n++){
   const i=n/spacing;
   play(Number.isInteger(i)&&i<actions.length?{act:actions[i],pressId:i+1}:{});
   if(closed.size===actions.length)break;
  }
  assert.equal(closed.size,actions.length,'every eligible edge must close');
  for(let i=0;i<actions.length;i++){
   const r=closed.get(i+1);
   assert.equal(r.act,actions[i]);assert.equal(r.status,'started',JSON.stringify(r));
   assert.ok(Number.isSafeInteger(r.actionInstance));starts.add(r.actionInstance);
   if(i)assert.ok(r.tick>closed.get(i).tick,'FIFO');
  }
  assert.equal(starts.size,actions.length);
  for(const packet of tape)step(copy,packet);
  assert.deepEqual(m,copy);
 });
}
