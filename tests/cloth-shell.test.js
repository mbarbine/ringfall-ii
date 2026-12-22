// tests/cloth-shell.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {shellContacts} from '../src/cloth-shell.js';
import {measureCloth} from '../tools/cloth-intersections.mjs';
import {preload,fittedActor} from '../tools/grip-continuity.mjs';
import {poseCard} from '../src/ensemble.js';
import {batches} from '../tools/cloth-scenes.mjs';
import {gripSequence} from '../tools/grip-sequence.mjs';
import {meshPolicy} from '../src/support-map.js';

function fixture(lining=false){
  // Deep transverse crossing. No corner lies on the opposing face.
  const world=Float32Array.of(-.042,0,-.04,.041,0,-.04,0,0,.04,
    0,-.024,-.067,0,.022,-.067,0,.012,.071);
  const rest=world.slice();for(let i=9;i<18;i+=3)rest[i]+=.8;
  const inside=new Uint8Array(6);
  if(lining)inside[3]=1;
  const graph={rep:Uint16Array.of(0,1,2,3,4,5)};
  const resolve=shellContacts({world,rest,inside,graph},{index:{array:[0,1,2,3,4,5]}});
  return {world,resolve};
}

test('two penetrating edges separate even when all vertices miss the original search radius',()=>{
  const {world,resolve}=fixture(),start=world.slice();
  assert.ok(resolve(10)>0);
  assert.equal(resolve(2),0);
  assert.notDeepEqual(world,start);
  for(let i=0;i<3;i++){
    const sum=p=>p[i]+p[i+3]+p[i+6]+p[i+9]+p[i+12]+p[i+15];
    assert.ok(Math.abs(sum(world)-sum(start))<1e-6);
  }
  const result=world.slice();
  world.set(start);resolve(10);
  assert.deepEqual(world,result);
  const lining=fixture(true);
  assert.equal(lining.resolve(),0);
  assert.deepEqual(lining.world,start);
});
for(const [slug,name,ids] of batches){
  const ticks={rear:[48,90],power:[32,33,34,62,64,94],slam:[13,24],large:[21,43,46]}[slug];
  test('independent fitted triangle check · '+name+' · '+ids.join(' and '),async()=>{
    await preload(ids);
    const actors=ids.map(fittedActor);
    try{
      gripSequence(name,{ids,until:ticks.at(-1)-1,observe(i,m){
        if(!ticks.some(t=>m.tick<=t&&m.tick>t-11))return;
        const state={...m,options:{...m.options,traversal:meshPolicy}};
        poseCard(actors,state);
        if(!ticks.includes(m.tick))return;
        assert.deepEqual(measureCloth(actors),{pair:0,waist:0,self:0},slug+' tick '+m.tick);
        for(const actor of actors)assert.ok(actor.ringwear.contact.world.every(Number.isFinite));
      }});
    }finally{actors.forEach(a=>a.release());}
  });
}
