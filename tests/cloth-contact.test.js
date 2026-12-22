// tests/cloth-contact.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {Float32BufferAttribute,ShaderLib} from 'three';
import {foldConstraints} from '../src/cloth-folds.js';
import {poseCard} from '../src/ensemble.js';
import {createMatch} from '../src/simulation.js';
import {fittedActor,preload} from '../tools/grip-continuity.mjs';
import {gripSequence} from '../tools/grip-sequence.mjs';
import {measureCloth} from '../tools/cloth-intersections.mjs';

// A corner of one panel just inside an opposing triangle. The panels
// are distant in the pattern even though the posed cloth overlaps.
function sample({depth=-.002,lining=false,local=false,aligned=false}={}){
  const world=Float32Array.of(-.02,-.02,0, .02,-.02,0, 0,.02,0,
    0,0,depth, .01,.12,depth, .12,.01,depth);
  const rest=world.slice();
  if(!local)for(let i=9;i<18;i+=3)rest[i]+=.4;
  const inside=new Uint8Array(6);
  if(lining)inside[3]=1;
  const graph={rep:Uint16Array.of(0,1,2,3,4,5)};
  const clothPattern=new Float32BufferAttribute(new Float32Array(24).fill(1),4);
  const g={index:{array:aligned?[0,1,2,3,5,4]:[0,1,2,3,4,5]},attributes:{clothPattern}};
  const solve=foldConstraints({world,rest,inside,graph,count:6,h:2},g);
  return {world,solve};
}

test('a fold separates on both sides and conserves the sum of free vertex corrections',()=>{
  const {world,solve}=sample();
  const before=world.slice();
  assert.equal(solve(),1);
  assert.ok(world[11]>before[11]&&world[2]<0&&world[5]<0&&world[8]<0);
  const sum=world.reduce((s,v,i)=>s+v-before[i],0);
  assert.ok(Math.abs(sum)<1e-7);
  const once=world.slice();
  world.set(before);
  solve();
  assert.deepEqual(world,once);
});

test('neighbours, turned linings, aligned panels and distant folds are left alone',()=>{
  for(const options of [{local:true},{lining:true},{aligned:true},{depth:.03}]){
    const {world,solve}=sample(options),before=world.slice();
    assert.equal(solve(),0);
    assert.deepEqual(world,before);
  }
});

const ids=['thomas','beer_bandit_bill'];
test('the switch and repeated rear squeeze clear both shirts without changing the recording',async()=>{
  await preload(ids);
  const actors=ids.map(fittedActor);
  const ticks=[9,10,11,25,40,48,54,65,79,93];
  const options={ids,until:92};
  try{
    const run=gripSequence('Rear hold',{...options,observe(i,m){
      poseCard(actors,m);
      if(!ticks.includes(m.tick))return;
      const {pair,self,waist}=measureCloth(actors);
      assert.equal(pair,0,'partner at '+m.tick);
      assert.equal(waist,0,'hem at '+m.tick);
      assert.ok(self<=5,'folds at '+m.tick+' = '+self);
    }});
    assert.deepEqual(run.m,gripSequence('Rear hold',options).m);
  }finally{for(const a of actors)a.release();}
});

test('the leg clears the shirt through the powerbomb pickup including the in-between frames',async()=>{
  const pair=['chelsea','chad'];
  await preload(pair);
  const actors=pair.map(fittedActor);
  try{
    gripSequence('Powerbomb',{ids:pair,until:35,observe(i,m){
      poseCard(actors,m);
      if(m.tick<31)return;
      assert.equal(m.players[0].mode,'carrier');
      assert.equal(measureCloth(actors).pair,0,'pickup at '+m.tick);
    }});
  }finally{for(const a of actors)a.release();}
});

test('lining compression is private, applied once and reset for archives and replay seeks',async()=>{
  await preload(ids);
  const actors=ids.map(fittedActor),[a,b]=actors;
  const m=createMatch({ids,seed:17});
  const body=a.surfaces[0].mesh,outer=a.ringwear.cloth;
  const under=body.geometry.attributes.kitCompression;
  const positions=body.geometry.attributes.position.array.slice();
  const vertexShader=mesh=>{
    const shader={...ShaderLib.standard,uniforms:{}};
    mesh.material.onBeforeCompile(shader);
    return shader.vertexShader;
  };
  try{
    assert.notEqual(under,b.surfaces[0].mesh.geometry.attributes.kitCompression);
    assert.match(vertexShader(body),/transformed\+=kitCompression/);
    assert.doesNotMatch(vertexShader(outer),/kitCompression/);
    poseCard(actors,m);
    const first=under.array.slice();
    assert.ok(first.some(x=>x!==0)&&first.every(Number.isFinite));
    poseCard(actors,{...m,version:38});
    assert.ok(!outer.visible&&under.array.every(x=>x===0));
    poseCard(actors,m);
    assert.deepEqual(under.array,first);
    assert.deepEqual(body.geometry.attributes.position.array,positions);
    for(const actor of actors)actor.lightRig=true;
    poseCard(actors,m,true,true);
    assert.ok(under.array.every(Number.isFinite));
    assert.equal(measureCloth(actors).pair,0);
  }finally{for(const actor of actors)actor.release();}
});
