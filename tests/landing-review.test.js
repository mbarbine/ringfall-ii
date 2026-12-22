// tests/landing-review.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaContextAdvice} from '../src/arena-context-calls.js';
import {meshPolicy,originalMesh} from '../src/support-map.js';
import {calls} from '../tools/aerial-sequence.js';
import {landingSequence,landingCases} from '../tools/landing-sequence.js';
import {landingRig} from '../tools/landing-rigs.mjs';
import {checkLanding} from '../tools/landing-matrix.mjs';

for(const id of Object.keys(calls))test(id+' resolves the advertised shortcut once and distinguishes a guard, miss and counter',()=>{
 for(const slot of [0,1])for(const situation of landingCases){
  const opts={id,slot,test:situation};
  const tips=[];
  const r=landingSequence({...opts,observe(m,f,p){
   if(m.tick<32)return;
   const advice=arenaContextAdvice(m,f,p)?.cue;
   if(advice?.startsWith('Dive blocked'))tips.push('block');
   if(advice?.startsWith('Dive missed'))tips.push('miss');
   const stale={...m,events:m.events.map(e=>({...e,t:e.t-500}))};
   if(!f.airFrom?.miss)assert.doesNotMatch(arenaContextAdvice(stale,f,p)?.cue??'',/^Dive (blocked|missed)/);
  }});
  checkLanding(r);
  assert.deepEqual(landingSequence(opts),r);
  assert.deepEqual([...new Set(tips)],situation==='guard'?['block']:situation==='evade'?['miss']:[]);
 }
});

test('floor support, counter continuity and guard recovery survive the last aerial frame',async()=>{
 const ids=['chad','dale'];
 for(const [id,situation,slot,pair=ids,traversal] of [
  ['aerial','counter',0],['aerial_kick','counter',1],['aerial_elbow','guard',0],
  ['aerial_elbow','concrete',1,['sonny','wrecking_ball']],['frog_splash','evade',0],
  ['frog_splash','guard',1,['nova','wrecking_ball']],['frog_splash','clean',0],
  ['frog_splash','concrete',0,['sonny_young','wrecking_ball']],
  ['frog_splash','concrete',1,['wrecking_ball','sonny_young']],
  ['frog_splash','concrete',0,['sonny_young','wrecking_ball'],originalMesh],
  ['frog_splash','concrete',1,['wrecking_ball','sonny_young'],originalMesh],
  ['frog_splash','concrete',0,['sonny_young','wrecking_ball'],meshPolicy],
  ['frog_splash','concrete',1,['wrecking_ball','sonny_young'],meshPolicy]
 ])for(const light of [false,true]){
  const r=await landingRig({id,test:situation,slot,ids:pair,traversal},{light,reduced:light});
  assert.ok(r.sole>=-1&&r.knee>=60&&r.wrist>=65&&r.trunk>=0,JSON.stringify(r));
  assert.ok(r.hipStep<285&&r.handStep<360&&r.heads>=180,JSON.stringify(r));
 }
});
