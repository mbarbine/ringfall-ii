// tests/presentation-impact-wash-dominance.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {selectImpactWash} from '../src/impact-presentation.js';

const players=[{x:1,z:2},{x:-2,z:3}];
const full={t:20,type:'throw',target:1,deck:[7,8,1.75]};
const wash=(events,tick)=>selectImpactWash(events,tick,players);

for(const [label,tick] of [['peak',24],['decay',34]])test(`dominated simultaneous contacts skip nested classification at ${label}`,()=>{
  let classificationReads=0;
  const older=Array.from({length:63},(_,i)=>({...full,deck:[i,4,1.75],get contact(){classificationReads++;return {outcome:'hit'};}}));
  assert.deepEqual(wash([...older,full],tick),wash([full],tick));
  assert.equal(classificationReads,0);
});

test('weaker winners cannot prune a stronger or older-rising contact',()=>{
  const weak={...full,deck:[1,2,.5]};
  assert.deepEqual(wash([full,weak],24),wash([full],24));
  const older={...full,t:16,deck:[3,4,1.75]};
  assert.deepEqual(wash([older,full],20),wash([older],20));
  const outside={...full,t:25,deck:[9,9,1.75]};
  assert.deepEqual(wash([older,full,outside],20),wash([older],20));
});

test('exact expiry, tie order, physical budget, gaps and rejected outcomes remain unchanged',()=>{
  const earlier={...full,deck:[1,2,1.75]};
  const neutral=Array.from({length:63},()=>({t:20,type:'unknown'}));
  assert.deepEqual(wash([earlier,full],24),wash([full],24));
  assert.deepEqual(wash([earlier,...neutral],24),wash([earlier],24));
  assert.equal(wash([earlier,...neutral,{t:20}],24),null);
  assert.deepEqual(wash([earlier,null,{...full,contact:{outcome:'block'}}],24),wash([earlier],24));
  assert.equal(wash([earlier,full,null],52),null);
});

test('neutral non-landing envelopes cannot enter contact or impulse classification',()=>{
  let reads=0;
  const events=Array.from({length:64},()=>({t:20,type:'unknown',get contact(){reads++;return {outcome:'hit'};},get impulse(){reads++;return 1.75;}}));
  assert.equal(wash(events,24),null);
  assert.equal(reads,0);
  assert.deepEqual(wash([full],24),wash([{...full,outcome:'hit'}],24));
});
