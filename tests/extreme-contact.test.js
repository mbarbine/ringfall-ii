// tests/extreme-contact.test.js
import assert from 'node:assert/strict';
import test from 'node:test';
import {poseCard} from '../src/ensemble.js';
import {measureCloth} from '../tools/cloth-intersections.mjs';
import {currentCatalog} from '../tools/combat-motion-review.mjs';
import {preload,fittedActor} from '../tools/grip-continuity.mjs';
import {stageContact} from '../tools/surface-poses.mjs';

const ids=['holly_claw','mondo'];
const catalog=currentCatalog();
await preload(ids);

// Include the higher arches that lost clearance under a uniform widening.
for(const id of ['switch_air_kick','shining_wizard_kick','arc_kick','spring_uppercut',
  'tie_headbutt','env_chair_sweep','butterfly_suplex','thread_gutwrench',
  'jade_gutwrench','rolling_gutwrench','lotus_suplex','pivot_gutwrench']){
  test('compressed contact preserves the match and separates exterior panels · '+id,()=>{
    const actors=ids.map(fittedActor);
    const {ages,sample}=stageContact(catalog.get(id),ids,true);
    try{
      for(const age of ages){
        const m=sample(age),before=JSON.stringify(m);
        poseCard(actors,m);
        assert.equal(JSON.stringify(m),before);
        assert.deepEqual(measureCloth(actors),{self:0,waist:0,pair:0},id+' tick '+age);
      }
    }finally{for(const actor of actors)actor.release();}
  });
}
