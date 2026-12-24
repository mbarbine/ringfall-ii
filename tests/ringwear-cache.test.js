// tests/ringwear-cache.test.js
// Preserve the unchanged fitted-rig outputs while sharing immutable cloth work.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {preload,fittedActor} from '../tools/grip-continuity.mjs';
import {garmentRigs,drapeCases,deformCase,garmentFingerprint} from '../tools/ringwear-equivalence-cases.mjs';

const reference=JSON.parse(await readFile(new URL('./fixtures/ringwear-cache-reference.json',import.meta.url),'utf8'));
assert.equal(reference.revision,'103e6f01bd475c9401825e9509c742c6585db7ce');
assert.deepEqual(reference.inputs,drapeCases);
assert.deepEqual(reference.rigs,garmentRigs);

for(const id of garmentRigs)test('fitted cloth matches the unchanged scalar reference through same-tick poses and rewind · '+id,async()=>{
  await preload([id,'chad']);
  const actors=[fittedActor(id),fittedActor('chad')],observed=[];
  const original=actors[0].surfaces[0].mesh.geometry.attributes.position.array.slice();
  try{
    for(const [index,frame] of drapeCases.entries()){
      deformCase(actors,frame);
      const actual=garmentFingerprint(actors[0]);observed.push(actual);
      assert.deepEqual(actual,reference.observations[id][index],frame.name);
      assert.deepEqual(actors[0].surfaces[0].mesh.geometry.attributes.position.array,original,'source body moved');
    }
    assert.notEqual(observed[4].world,observed[5].world,'same-tick bone changes must update the cloth surface');
    assert.deepEqual(observed.at(-1),observed[0],'rewind must recover the complete original surface');
  }finally{for(const actor of actors)actor.release();}
});
