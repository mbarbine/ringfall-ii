// tests/stage-cloth.test.js
import assert from 'node:assert/strict';
import test from 'node:test';
import {physicsTake} from '../tools/physics-sequence.mjs';
import {fittedActor,preload} from '../tools/grip-continuity.mjs';
import {measureCloth} from '../tools/cloth-intersections.mjs';
import {poseCard} from '../src/ensemble.js';

for(const kind of ['cases','tower'])test(kind+' keeps the resting shirt and the climbing sleeve clear',async()=>{
  const {s,ticks}=physicsTake(kind,1),ids=s.m.options.ids;
  await preload(ids);
  const actors=ids.map(fittedActor);
  try{
    // Follow the climb, the step over the lid, the launch and descent.
    // Include consecutive samples and seeks into a compressed fold.
    for(const i of [2,3,4,5,7,9]){
      const t=ticks[i];
      for(const m of s.frames.slice(t-2,t))poseCard(actors,m);
      const failures=[];
      const result=measureCloth(actors,(type,a,b)=>failures.push([a.slot,type,a.k,b.k]));
      assert.deepEqual(result,{self:0,waist:0,pair:0},JSON.stringify({kind,t,failures}));
    }
  }finally{actors.forEach(a=>a.release());}
});
