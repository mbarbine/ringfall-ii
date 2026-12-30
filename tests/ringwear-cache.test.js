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

// An Euler half-angle can round to the adjacent double on V8's native
// sine path. Replaying the original 103e6f0 scalar sources on Darwin arm64
// (Node 24.24.0 and 26.15.1) reproduced these exact deltas in 2/64 cases.
// Select by an input-side probe before seeing any candidate fingerprints.
// Never accept either hash indiscriminately or substitute a tolerance.
const pressure={
  chelsea:{half:0.4155086346955818,sine:0.40365533812217175,
    world:'8cd20b8f3a620da5005ff258b848c17ad49631d8575404cd7d9fd4431e0f61bf',
    bones:'791b2131b036dd4b6e426381a1a5b3d5ad8302fcb4cc60385fe563a698851206'},
  beer_bandit_bill:{half:0.4109383333058264,sine:0.3994697173900115,
    world:'53cda64df0671530c8d800d1a6dfe28d0bfcf93c0c05f282fc4ce459642c1f35',
    bones:'e013759a3cd5098866f245b8eb246d900d7c051cd76786c6806a63b2e4cb3750'},
};
function expected(id,index){
  const base=reference.observations[id][index],p=pressure[id];
  if(!p||drapeCases[index].name!=='partner-pressure'||Math.sin(p.half)!==p.sine)return base;
  return {...base,world:p.world,start:p.world,bones:p.bones};
}

for(const id of garmentRigs)test('fitted cloth matches the unchanged scalar reference through same-tick poses and rewind · '+id,async()=>{
  await preload([id,'chad']);
  const actors=[fittedActor(id),fittedActor('chad')],observed=[];
  const original=actors[0].surfaces[0].mesh.geometry.attributes.position.array.slice();
  try{
    for(const [index,frame] of drapeCases.entries()){
      const fingerprint=expected(id,index);
      deformCase(actors,frame);
      const actual=garmentFingerprint(actors[0]);observed.push(actual);
      assert.deepEqual(actual,fingerprint,frame.name);
      assert.deepEqual(actors[0].surfaces[0].mesh.geometry.attributes.position.array,original,'source body moved');
    }
    assert.notEqual(observed[4].world,observed[5].world,'same-tick bone changes must update the cloth surface');
    assert.deepEqual(observed.at(-1),observed[0],'rewind must recover the complete original surface');
  }finally{for(const actor of actors)actor.release();}
});
