// tests/face-performance.test.js
import assert from 'node:assert/strict';
import test from 'node:test';
import {ShaderLib,Vector3} from 'three';
import {createMatch,step} from '../src/simulation.js';
import {packFrame,readFrame} from '../src/broadcast.js';
import {roster} from '../src/league.js';
import {fighterCondition} from '../src/condition-presentation.js';
import {stageMoment} from '../src/performance.js';
import {poseCard} from '../src/ensemble.js';
import {facePerformance,faceRecipe,families} from '../src/face-performance.js';
import {applyFace,bindFace} from '../src/face-rig.js';
import {preload,fittedActor} from '../tools/grip-continuity.mjs';

const options={ids:['beer_bandit_bill','thomas'],venue:'turkey_dome',seed:17,closeStart:true};
function read(m,slot=0,reduced=false){
  const f=m.players[slot];
  return facePerformance(m,f,fighterCondition(f),reduced);
}
function finish(seed=17,method='Pinfall',winner=1){
  const m=createMatch({...options,seed});
  m.tick=3300;
  m.phase='result';
  m.result={winner,method,tick:m.tick};
  return m;
}

test('the 1,000 studies have distinct bounded control vectors, independent of labels',()=>{
  const rows=new Set();
  for(const family of families)for(let i=0;i<40;i++){
    const {corner,cheek,part,brow,lid,bias}=faceRecipe(family,i);
    const values=[corner,cheek,part,brow,lid,bias];
    assert.ok(values.every(x=>Number.isFinite(x)&&Math.abs(x)<=1));
    assert.ok(Math.min(part,cheek,lid)>=0);
    rows.add(values.map(x=>x.toFixed(5)).join('/'));
  }
  assert.equal(rows.size,1000);
  for(const v of [40,-1,1.5,NaN])assert.throws(()=>faceRecipe('welcome',v),RangeError);
  assert.throws(()=>faceRecipe('unknown',1),RangeError);
});

test('both seats smile through walk-in, held bell and direct starts before settling',()=>{
  for(const {id} of roster)for(const closeStart of [true,false]){
    const m=createMatch({...options,ids:[id,id==='chad'?'dale':'chad'],closeStart});
    assert.notEqual(read(m,0).family,read(m,1).family);
    for(const slot of [0,1]){
      const cue=read(m,slot);
      assert.ok(cue.corner>.7&&cue.cheek>.65&&cue.part>.3,id);
      assert.deepEqual(read(stageMoment(m,1.58,false),slot),cue);
      assert.deepEqual(read({...m,tick:2207.1,atBell:true},slot),cue);
      assert.deepEqual(read(m,slot,true),cue);
      assert.equal(read({...m,tick:65},slot).weight,.5);
      assert.equal(read({...m,tick:96},slot),null);
    }
  }
});

test('first press hands off to exertion and actual contact, then never restarts the grin',()=>{
  for(const slot of [0,1])for(const input of [{act:'punch'},{guard:true}]){
    const m=createMatch(options),commands=[{},{}];
    commands[slot]=input;
    const weights=[];
    for(let i=0;i<6;i++){
      step(m,i?[{},{}]:commands);
      weights.push(read(m,1-slot)?.weight??0);
    }
    assert.ok(weights[0]>.8&&weights.every((v,i)=>!i||v<weights[i-1]));
    assert.equal(weights.at(-1),0);
    assert.equal(read(m,slot).family,input.guard?'resolve':'exertion');
    const observed=new Set();
    for(let i=0;i<48;i++){
      step(m,[{},{}]);
      for(const s of [0,1]){
        const cue=read(m,s);
        if(cue)observed.add(cue.family);
        assert.ok(!(cue?.corner>0));
      }
    }
    if(input.act)assert.ok(observed.has('flinch'));
  }
});

test('finish varies per booking and condition, survives roundtrip, seek and reduced motion',()=>{
  const observed=new Set(),winners=new Set(),finishes=new Set();
  for(let seed=1;seed<=160;seed++){
    const m=finish(seed),before=structuredClone(m);
    const top=stageMoment(m,1.5,true);
    const cue=read(top,1);
    assert.ok(cue.corner>0&&read(top,0).corner<0);
    assert.equal(read(stageMoment(m,0,true),1).weight,0);
    assert.equal(read(stageMoment(m,0,true),1,true).weight,1);
    assert.deepEqual(read(stageMoment(m,2.35,true),1),{...cue,weight:.88});
    assert.deepEqual(read(top,1),cue);
    const remote=readFrame(createMatch(m.options),JSON.parse(JSON.stringify(packFrame(m))));
    assert.deepEqual(read(stageMoment(remote,1.5,true),1),cue);
    assert.deepEqual(read(remote,1),read(m,1));
    assert.deepEqual(m,before);
    observed.add(cue.family+cue.variant);
    finishes.add([cue.corner,cue.cheek,cue.part,cue.brow,cue.lid,cue.bias].map(v=>v.toFixed(4)).join('/'));
    winners.add(cue.family);
  }
  assert.ok(observed.size>80&&winners.size===5);
  assert.equal(finishes.size,160);
  for(const method of ['Knockout','Standing ten-count']){
    const m=finish(1,method,0);
    assert.equal(read(m,1).family,'dazed');
    assert.ok(['roar','pride','defiance'].includes(read(m).family));
  }
  const draw=finish(42,'Time expired',null);
  for(const slot of [0,1])assert.ok(['uncertain','resigned'].includes(read(draw,slot).family));
  const m=finish(17,'Submission',0);
  assert.ok(['spent','aching'].includes(read(m,1).family));
  const worn=new Set();
  for(let seed=0;seed<48;seed++){
    const m=finish(seed);
    Object.assign(m.players[1],{stamina:0,hp:26,damageMap:{head:[.77,.42]}});
    worn.add(read(m,1).family);
  }
  assert.ok(worn.has('exhausted')&&!worn.has('roar'));
});

test('teammates share the result, and training, exploration and history stay separate',()=>{
  const m=createMatch({...options,mode:'tag',ids:[...options.ids,'chad','dale']});
  m.tick=3000;
  m.result={winner:2,team:0,method:'Pinfall',tick:m.tick};
  for(const slot of [0,1,2,3])assert.equal(read(m,slot).corner>0,slot%2===0);
  for(const patch of [{version:38},{showground:true},{options:{mode:'training'}}])
    assert.equal(read({...m,...patch}),null);
  assert.equal(bindFace({attributes:{position:{count:2}}},new Vector3()).fit,null);
});

test('every production head fits a separate arch and resets controls without touching authority',async()=>{
  const ids=roster.map(f=>f.id);
  await preload(ids);
  for(const id of ids){
    const m=createMatch({...options,ids:[id,id==='thomas'?'chad':'thomas']});
    const actors=m.players.map(p=>fittedActor(p.id));
    const {face,mesh}=actors[0].surfaces[0];
    try{
      assert.ok(face.fit,id);
      assert.equal(face.teeth.parent,actors[0].bones.head);
      assert.ok(face.teeth.geometry.attributes.position.array.every(Number.isFinite));
      const before=structuredClone(m);
      poseCard(actors,m,false,true);
      assert.deepEqual(m,before);
      assert.ok(face.teeth.visible&&face.mouth.value.x>.7&&face.eyes.value.x!==0,id);
      const shader={...ShaderLib.standard,uniforms:{}};
      mesh.material.onBeforeCompile(shader);
      assert.equal(shader.uniforms.frMouth,face.mouth);
      assert.equal(shader.uniforms.frEyes,face.eyes);
      const opening=face.mouth.value.toArray();
      poseCard(actors,{...m,tick:120});
      assert.equal(face.teeth.visible,false);
      assert.deepEqual(face.mouth.value.toArray(),[0,0,0,0]);
      poseCard(actors,m);
      assert.deepEqual(face.mouth.value.toArray(),opening);
      applyFace(face,null);
      assert.equal(face.eyes.value.lengthSq(),0);
    }finally{actors.forEach(a=>a.release());}
    assert.equal(face.teeth.parent,null);
  }
});

test('Turkey Dome CPU finish reproduces both faces with or without intervening reads',()=>{
  const m=createMatch(options),other=createMatch(options);
  let rewind;
  while(!m.result&&m.tick<18000){
    step(m,{});
    if(m.tick%12===0)read(m,m.tick%24===0?0:1);
    if(m.tick===120)rewind=structuredClone(m);
  }
  assert.ok(m.result);
  for(const copy of [other,rewind]){
    while(copy.tick<m.tick&&!copy.result)step(copy,{});
    assert.deepEqual(copy.result,m.result);
    assert.equal(copy.rng,m.rng);
    for(const seat of [0,1])assert.deepEqual(read(stageMoment(copy,2.35,true),seat),read(stageMoment(m,2.35,true),seat));
  }
});
