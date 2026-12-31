// tests/gameplay-impact-late-paint.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {impactPaintGate,impactPaintDeadline} from '../src/combat-clock.js';

const card=()=>({version:39,phase:'live',tick:301});
const latch=m=>({game:m,tick:m.tick,at:1000});
for(const delay of [impactPaintDeadline,impactPaintDeadline+1,5000]){
 test(`late draw retains current resolved contact at ${delay}ms`,()=>{
  const m=card(),p=latch(m),now=p.at+delay;
  // Model advancePlay's gate before its draw, not a rendered contact.
  if(impactPaintGate(p,m,false,now,false,true,true)!=='wait')m.tick++;
  assert.equal(m.tick,p.tick);
 });
 test(`timer still releases at ${delay}ms without a draw`,()=>{
  const m=card(),p=latch(m),now=p.at+delay;
  for(const singleStep of [false,true])assert.equal(impactPaintGate(p,m,false,now,singleStep,true),'clear');
 });
}
test('timer and paint retain stale identity, network, invalid clock and archival guards',()=>{
 const m=card(),p=latch(m),now=6000;
 assert.equal(impactPaintGate(p,{...m},false,now,false,true,true),'clear');
 assert.equal(impactPaintGate({...p,tick:300},m,false,now,false,true,true),'clear');
 assert.equal(impactPaintGate(p,m,true,now,false,true,true),'clear');
 assert.equal(impactPaintGate({...p,at:NaN},m,false,now,false,true,true),'clear');
 for(const version of [38,30,9]){
  const old={...m,version};
  assert.equal(impactPaintGate(latch(old),old,false,now,false,true,true),'clear');
 }
 const ended={...m,phase:'result'};
 assert.equal(impactPaintGate(latch(ended),ended,false,now,false,true,true),'clear');
 assert.equal(impactPaintGate(p,m,false,now,false,false,true),'wait');
 assert.equal(impactPaintGate(p,m,false,now,true,false,true),'clear');
});
