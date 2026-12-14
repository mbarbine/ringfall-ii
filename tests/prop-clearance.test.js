// tests/prop-clearance.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {ShaderLib,Vector3} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {createMatch,step} from "../src/simulation.js";
import {clearLooseProps,looseRadius,sampleLooseProps} from "../src/prop-clearance.js";
import {loosePiece,heldPiece,updatePiece} from "../src/environment.js";
import {packFrame,readFrame,sampleFrame} from "../src/broadcast.js";
import {buildActor} from "../src/actors.js";
import {fitOfficial,followOfficial} from "../src/official.js";
import {poseCard} from "../src/ensemble.js";
import art from "../src/data/visuals.json" with {type:"json"};

const gear=(m,kind="bin")=>m.objects.find(o=>o.kind===kind);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const quiet=[{},{}];

async function actor(id) {
  const bytes=await readFile(new URL("../public"+art.fighters[id].model,import.meta.url));
  const gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),"");
  return buildActor(id,gltf.scene);
}

test("a moving wrestler pushes either loose prop without moving a previous replay frame",()=>{
  for(const kind of ["bin","chair"]) {
    const m=createMatch({venue:"backstage"}), [a,b]=m.players;
    const o=gear(m,kind), prior=structuredClone(o);
    Object.assign(a,{x:o.x-1.35,z:o.z,angle:Math.PI/2});
    Object.assign(b,{x:o.x+3.6,z:o.z});
    const tape=structuredClone(m), before=packFrame(m);
    let peak=0;
    for(let i=0;i<31;i++) {
      const old=gear(m,kind);
      for(const match of [m,tape])step(match,[{x:1,run:true},{}]);
      const now=gear(m,kind);
      assert.ok(distance(now,a)>=looseRadius[kind]+.419);
      assert.equal(now.uses,o.uses);
      peak=Math.max(peak,distance(old,now));
    }
    assert.ok(gear(m,kind).x>prior.x+.7);
    assert.ok(peak<.25);
    assert.deepEqual(tape,m);
    assert.deepEqual(gear(before,kind),prior);
    assert.equal(loosePiece(m,a).kind,kind);
    step(m,[{act:"prop"},{}]);
    assert.equal(heldPiece(m,0),undefined);
    for(let tick=0;tick<15;tick++)step(m,[{},{}]);
    assert.equal(heldPiece(m,0).kind,kind);
  }
});

test("an occupied center, a second wrestler and the apron cannot trap a loose bin",()=>{
  for(const venue of ["backstage","yard","dome","turkey_dome","underground"]) {
    const m=createMatch({venue}),[a,b]=m.players,o=gear(m);
    const x=o.outside?-6.1:o.x;
    updatePiece(m,"bin",{x});
    Object.assign(a,{x,z:o.z,outside:o.outside,angle:0});
    Object.assign(b,{x:x-.77,z:o.z,outside:o.outside});
    const players=structuredClone(m.players);
    clearLooseProps(m);
    for(const f of m.players)assert.ok(distance(f,gear(m))>=.71-1e-6);
    if(o.outside)assert.ok(gear(m).x<=-5.75-looseRadius.bin);
    assert.deepEqual(m.players,players);
    const settled=m.objects;
    clearLooseProps(m);
    assert.equal(m.objects,settled);
  }
});

test("keep the full grounded body clear, preserve held, airborne, destroyed and old-rules objects",()=>{
  const m=createMatch({venue:"backstage"}),f=m.players[0],o=gear(m);
  Object.assign(f,{x:o.x,z:o.z+1.1,angle:0,mode:"down",landed:true});
  clearLooseProps(m);
  assert.ok(Math.abs(gear(m).x-f.x)>=.62);
  for(const detail of [{owner:0},{flight:{t:2}},{brokenAt:0},{outside:true},{legacy:true}]) {
    const match=createMatch({venue:"yard",rules:detail.legacy?20:undefined});
    updatePiece(match,"bin",{x:match.players[0].x,z:0,...detail});
    const original=match.objects;
    clearLooseProps(match);
    assert.equal(match.objects,original);
  }
});

test("compact rooms slide only loose props and preserve the landing for a committed throw",()=>{
  const m=createMatch({venue:"backstage"}),o=gear(m);
  const [a,b]=m.players;
  Object.assign(a,{x:o.x-.74,z:o.z,angle:Math.PI/2});
  Object.assign(b,{x:o.x+2.9,z:o.z});
  const old=structuredClone(m);
  for(let i=0;i<6;i++)step(m,[{x:1},{}]);
  const next=readFrame(old,packFrame(m,0,old.objects));
  assert.ok(gear(next).x>o.x);
  const mid=sampleFrame(old,next,m.tick/2);
  assert.ok(Math.abs(gear(mid).x-(gear(next).x+o.x)/2)<1e-6);
  updatePiece(m,"bin",{owner:0});
  assert.equal(sampleLooseProps(old.objects,m.objects,.5),old.objects);

  for(const rules of [25,38,39]) {
    const slam=createMatch({rules,venue:"backstage"});
    const [owner,receiver]=slam.players,bin=gear(slam);
    Object.assign(owner,{x:bin.x-1.48,z:bin.z,angle:Math.PI/2});
    Object.assign(receiver,{x:owner.x+.74,z:bin.z,angle:-Math.PI/2});
    for(const act of ["grapple","prop"])step(slam,[{act},{}]);
    if(rules>=38) {
      for(let t=0;t<40 && owner.mode==="grip";t++)step(slam,quiet);
      assert.equal(owner.mode,"carrier");
    }
    step(slam,[{act:"punch"},{}]);
    for(let t=0;t<110;t++)step(slam,quiet);
    assert.equal(slam.events.filter(e=>e.type==="break" && e.prop==="bin").length,1);
    assert.ok(gear(slam).brokenAt>0);
  }
});

test("fitted lower bodies clear the bin in a backstage collar tie and release",async()=>{
  for(const rules of [25,38,39])for(const ids of [["chad","dale"],["atlas","chelsea"]]) {
    const m=createMatch({rules,ids,venue:"backstage"}),[a,b]=m.players,o=gear(m);
    const actors=await Promise.all(ids.map(actor));
    Object.assign(a,{x:o.x,z:o.z,angle:-Math.PI/2});
    Object.assign(b,{x:o.x-.96,z:o.z,angle:Math.PI/2});
    let min=Infinity,at;
    try {
      for(let tick=0;tick<(rules>=38?128:100);tick++) {
        const act=tick===0?"grapple":tick===19?(rules===39?"throw":rules===38?"grapple":"kick"):null;
        step(m,[{act},{}]);poseCard(actors,m);
        const bin=gear(m);
        if(bin.brokenAt!=null)break;
        for(const [name,radius] of [["pelvis",.19],["leftShin",.11],["rightShin",.11],["leftFoot",.11],["rightFoot",.11]]) {
          const point=actors[0].bones[name].getWorldPosition(new Vector3());
          if(point.y-radius>.82)continue;
          const gap=distance(point,bin)-looseRadius.bin-radius;
          if(gap<min){min=gap;at={tick,name,mode:a.mode};}
        }
      }
      assert.ok(m.events.some(e=>e.type==="throw"));
      assert.ok(Number.isFinite(min) && min>=0,JSON.stringify({rules,ids,min,at}));
    } finally {for(const a of actors)a.release();}
  }
});

test("the referee keeps fitted irises, blinks and uniform stripes in the same shader",async()=>{
  const ref=fitOfficial(await actor("vex"));
  try {
    const surface=ref.rig.surfaces[0],shader={...ShaderLib.standard,uniforms:{}};
    surface.mesh.material.onBeforeCompile(shader);
    assert.match(shader.fragmentShader,/frIris/);
    assert.match(shader.fragmentShader,/stripe/);
    assert.equal(shader.uniforms.frLook,surface.look);
    const m=createMatch();
    m.tick=53;
    followOfficial(ref,m,0,0,1/60,true,false);
    assert.equal(surface.look.value.y,1);
    m.tick+=40;
    followOfficial(ref,m,0,0,1/60,false,false);
    assert.ok(surface.look.value.y<.001);
  } finally {ref.release();}
});
