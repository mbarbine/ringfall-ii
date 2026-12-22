// tests/ringwear.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {ShaderLib,Vector3} from 'three';
import {fittedActor,preload} from '../tools/grip-continuity.mjs';
import {gripSequence} from '../tools/grip-sequence.mjs';
import {buildActor} from '../src/actors.js';
import {roster} from '../src/league.js';
import {createMatch,step} from '../src/simulation.js';
import {poseCard} from '../src/ensemble.js';
import {stageMoment} from '../src/performance.js';
import {royals} from '../src/royal-card.js';
import {cutFor} from '../src/ringwear-pattern.js';
import art from '../src/data/visuals.json' with {type:'json'};

const ids=['thomas','chad'];
const options={ids,venue:'dome',seed:17,closeStart:true};
const points=a=>a.ringwear.cloth.geometry.attributes.position.array.slice();
function hem(actor){
  const h=actor.surfaces[0].mesh.geometry.boundingBox.max.y;
  const {position:p,clothPattern:c,clothLoad:l}=actor.ringwear.cloth.geometry.attributes;
  let n=0,rise=0,pull=0,bunch=0,gap=0;
  for(let i=0;i<p.count;i++){
    if(c.getW(i)<0||c.getY(i)/h>.58||l.getZ(i)<-2)continue;
    n++;
    rise+=(p.getY(i)-c.getY(i))/h;
    gap+=Math.hypot(p.getX(i)-c.getX(i),p.getZ(i)-c.getZ(i))/h;
    pull+=l.getX(i);bunch+=l.getY(i);
  }
  assert.ok(n>15);
  return {rise:rise/n,pull:pull/n,bunch:bunch/n,gap:gap/n};
}

test('all roster cuts retain the opaque kit, normalized binding, valid folds and isolated disposal',async()=>{
  await preload(roster.map(f=>f.id));
  for(const {id} of roster){
    const a=fittedActor(id);
    const {cloth,update}=a.ringwear;
    const body=a.surfaces[0].mesh,g=cloth.geometry;
    const original=body.geometry.attributes.position.array.slice();
    const {position,skinIndex,skinWeight,normal,clothPattern,clothLoad}=g.attributes;
    const h=body.geometry.boundingBox.max.y;
    assert.notEqual(body.geometry,g);
    assert.equal(body.skeleton,cloth.skeleton);
    assert.equal(cloth.visible,false);
    assert.equal(cloth.material.map,body.material.map);
    assert.ok(g.index.count/3>4000&&g.index.count/3<8000,id);
    assert.ok(g.index.array.every(i=>i<position.count));
    update({mode:'ready'},0,false,false);
    assert.ok([position,normal,clothLoad].every(a=>a.array.every(Number.isFinite)),id);
    let shirt=0,tights=0;
    for(let i=0;i<position.count;i++){
      if(clothPattern.getW(i)>0)shirt++;else tights++;
      let sum=0;
      for(let j=0;j<4;j++){
        const w=skinWeight.getComponent(i,j);
        assert.ok(w>=0&&skinIndex.getComponent(i,j)<body.skeleton.bones.length,id);
        sum+=w;
      }
      assert.ok(Math.abs(sum-1)<.0001,id);
      assert.ok(Math.hypot(position.getX(i)-clothPattern.getX(i),position.getY(i)-clothPattern.getY(i),
        position.getZ(i)-clothPattern.getZ(i))<.043*h,id);
    }
    assert.ok(shirt>900&&tights>600,id);
    const actual=normal.array.slice();
    g.computeVertexNormals();
    assert.ok(normal.array.every((v,i)=>Math.abs(v-actual[i])<1e-6),id);
    assert.equal(body.visible,true);
    assert.deepEqual(body.geometry.attributes.position.array,original);
    let freed=0;
    for(const thing of [g,cloth.material])thing.addEventListener('dispose',()=>freed++);
    a.release();a.release();
    assert.equal(freed,2);assert.equal(cloth.parent,null);
  }
});

test('outer layer shares live wear uniforms and binds the print to the original pattern',()=>{
  const a=fittedActor('chad'),surface=a.surfaces[0];
  try{
    const shader={...ShaderLib.standard,uniforms:{}};
    const material=a.ringwear.cloth.material;
    material.onBeforeCompile(shader);
    assert.notEqual(material.customProgramCacheKey(),surface.mesh.material.customProgramCacheKey());
    assert.equal(shader.uniforms.frWet,surface.wet);
    assert.equal(shader.uniforms.frFabric,surface.fabric);
    assert.equal(shader.uniforms.frWear,surface.wear);
    assert.equal(shader.uniforms.frFinish,surface.finish);
    assert.match(shader.vertexShader,/frLocal=clothPattern.xyz/);
    assert.match(shader.vertexShader,/frDrape=vec4\(clothLoad/);
    assert.match(shader.fragmentShader,/skin=0.; float stainWet/);
    assert.match(shader.fragmentShader,/clothRelief\+=.0021\*fold/);
  }finally{a.release();}
});

test('raising both arms lifts and tensions the shirt, hip flex redistributes folds without moving the print',async()=>{
  await preload(ids);
  const actors=ids.map(fittedActor),[a]=actors,m=createMatch(options);
  try{
    const before=structuredClone(m);
    poseCard(actors,m);
    assert.deepEqual(m,before);
    const ready=hem(a),g=a.ringwear.cloth.geometry;
    const uv=g.attributes.uv.array.slice(),pattern=g.attributes.clothPattern.array.slice();
    const start=points(a);
    poseCard(actors,stageMoment(m,1.46,false));
    const raised=hem(a);
    assert.ok(raised.rise>ready.rise+.006);
    assert.ok(raised.pull>ready.pull+.18&&raised.bunch<ready.bunch);
    for(let i=0;i<=12;i++){
      step(m,[i===0?{act:'kick'}:{},{}]);
      poseCard(actors,m);
    }
    assert.ok(hem(a).bunch>raised.bunch);
    assert.notDeepEqual(points(a),start);
    assert.deepEqual(g.attributes.clothPattern.array,pattern);
    assert.deepEqual(g.attributes.uv.array,uv);
    assert.equal(a.ringwear.cloth.morphTargetInfluences[0],a.surfaces[0].mesh.morphTargetInfluences[0]);
    poseCard(actors,{...m,version:38});
    assert.ok(actors.every(actor=>!actor.ringwear.cloth.visible));
    poseCard(actors,m);
    assert.ok(actors.every(actor=>actor.ringwear.cloth.visible));
  }finally{actors.forEach(a=>a.release());}
});

test('same pose seeks exactly, wet fabric clings and accessibility skips secondary motion',()=>{
  const a=fittedActor('chad'),f={mode:'ready',speed:3,distance:.27,reaction:{t:12}};
  const {update}=a.ringwear;
  try{
    update(f,15,false,false);
    const hit=points(a);
    update(f,16,true,false);
    const still=points(a);
    assert.notDeepEqual(hit,still);
    update(f,15,false,true);
    assert.deepEqual(points(a),still);
    update(f,15,false,false);
    assert.deepEqual(points(a),hit);
    const dry=hem(a).gap;
    a.surfaces[0].wet.value=1;
    update(f,15,false,false);
    assert.ok(hem(a).gap<dry);
  }finally{a.release();}
});

test('a nearby palm compresses the panel locally and releases it on separation',()=>{
  const a=fittedActor('chad'),body=a.surfaces[0].mesh;
  const hand=body.localToWorld(new Vector3(.042,.61,.088).multiplyScalar(body.geometry.boundingBox.max.y));
  const far={getWorldPosition:p=>p.set(30,30,30)};
  const partner={chest:far,leftHand:{getWorldPosition:p=>p.copy(hand)},rightHand:far};
  const {update}=a.ringwear;
  try{
    update({},0);const rest=points(a),gap=hem(a).gap;
    update({},0,false,false,partner);
    assert.ok(hem(a).gap<gap);
    const pressed=points(a);
    assert.ok(pressed.some((v,i)=>v!==rest[i]));
    assert.ok(pressed.filter((v,i)=>v===rest[i]).length>rest.length*.8);
    update({},0,false,false,{...partner,leftHand:far});
    assert.deepEqual(points(a),rest);
  }finally{a.release();}
});

test('both sides of an actual slam stay finite through landing without changing the recording',async()=>{
  await preload(ids);
  const actors=ids.map(fittedActor),run={ids,until:85},reference=gripSequence('Slam',run);
  try{
    const played=gripSequence('Slam',{...run,observe(i,m){
      poseCard(actors,m);
      for(const a of actors){
        const g=a.ringwear.cloth.geometry;
        assert.ok(g.attributes.position.array.every(Number.isFinite));
        assert.ok(g.attributes.clothLoad.array.every(Number.isFinite));
      }
    }});
    assert.ok(played.m.events.some(e=>e.type==='throw'&&e.outcome==='hit'));
    assert.deepEqual(played.m,reference.m);
  }finally{actors.forEach(a=>a.release());}
});

test('young cuts inherit the measured templates and custom royal builds fit independently',async()=>{
  for(const {id} of roster)if(id.endsWith('_young'))assert.deepEqual(cutFor(id),cutFor(id.slice(0,-6)));
  for(const creation of Object.values(royals)){
    const id=creation.base,buf=await readFile('public'+art.fighters[id].model);
    const {scene}=await new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length),'');
    const actor=buildActor(id,scene,{creation});
    try{
      assert.deepEqual(actor.ringwear.cut,cutFor(id,creation));
      actor.ringwear.update({mode:'down'},0,true,true);
      assert.ok(hem(actor).gap>0);
    }finally{actor.release();}
  }
});
