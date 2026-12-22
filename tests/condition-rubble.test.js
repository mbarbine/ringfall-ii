import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {Box3,BoxGeometry,InstancedMesh,Matrix4,MeshStandardMaterial,Object3D,Quaternion,Vector3} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {buildActor} from "../src/actors.js";
import {fighterCondition} from "../src/condition-presentation.js";
import {debrisPose} from "../src/debris-pose.js";
import {drawEquipment} from "../src/environment-render.js";
import {poseCard} from "../src/ensemble.js";
import {createMatch} from "../src/simulation.js";
import art from "../src/data/visuals.json" with {type:"json"};
const match=()=>createMatch({ids:["chad","dale"]});
async function rig(id) {
  const bytes=await readFile(new URL("../public"+art.fighters[id].model,import.meta.url));
  return buildActor(id,(await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),"")).scene);
}

test("condition uses reserve and only injuries logged in the damage map",()=>{
  const p=match().players[0];
  assert.equal(fighterCondition(p).caption,"");
  Object.assign(p,{stamina:9,hp:78,damageMap:{head:[.19,.28],leg:[.21,.67]}});
  const before=structuredClone(p),sample=fighterCondition(p);
  assert.equal(sample.caption,"Gassed · Right leg hurt");assert.ok(sample.breath>.7);
  assert.deepEqual(p,before);delete p.damageMap;assert.equal(fighterCondition(p).caption,"Gassed");
});

test("real low-reserve breathing is seekable, keeps boots planted, and obeys reduced motion",async()=>{
  const actors=await Promise.all(["chad","dale"].map(rig)),m=match(),[a]=actors,p=m.players[0];
  m.version=39;m.tick=128;Object.assign(p,{mode:"ready",speed:0,guard:false,x:-1,z:0});Object.assign(m.players[1],{x:1,z:0});
  const q=()=>a.bones.chest.getWorldQuaternion(new Quaternion());
  const feet=()=>a.contacts.map(c=>c.leg.tip.getWorldPosition(new Vector3()));
  try {
    // Reduced motion suppresses the independent sparring rhythm. Measure
    // fatigue against a fresh pose at the same tick in each motion mode.
    poseCard(actors,m,true,true);
    const reducedFresh=q(),reducedFeet=feet();
    poseCard(actors,m);const fresh=q(),planted=feet();p.stamina=9;
    poseCard(actors,m);const tired=q();assert.ok(tired.angleTo(fresh)>.02);
    feet().forEach((boot,i)=>assert.ok(boot.distanceTo(planted[i])<.01));
    m.tick+=16;poseCard(actors,m);m.tick-=16;a.transition.tick=-99;poseCard(actors,m);
    assert.ok(tired.angleTo(q())<.001);
    poseCard(actors,m,true,true);
    assert.ok(q().angleTo(reducedFresh)<.001);
    feet().forEach((boot,i)=>assert.ok(boot.distanceTo(reducedFeet[i])<.01));
    poseCard(actors,m);
    assert.ok(q().angleTo(tired)<.001);
  } finally { actors.forEach(a=>a.release()); }
});

test("instanced timber rubble is seekable, independent, and stays on the outside floor",()=>{
  const prop={kind:"pallet",outside:true,x:1,z:2,brokenAt:100,bend:0},model=new Object3D();
  const batch=()=>new InstancedMesh(new BoxGeometry(),new MeshStandardMaterial(),6);
  const fragments=batch(),scars=batch(),set={models:{pallet:model},fragments,scars};
  const m={version:39,tick:100,objects:[prop],players:[]};
  const render=(tick,reduced=false)=>{
    m.tick=tick;drawEquipment(set,m,[],reduced);
    return Array.from({length:fragments.count},(_,i)=>{const matrix=new Matrix4();fragments.getMatrixAt(i,matrix);return matrix;});
  };
  try {
    assert.equal(render(99).length,0);assert.equal(model.visible,true);const launch=render(107),dwell=render(148);
    assert.equal(dwell.length,6);assert.equal(model.visible,false);
    assert.notDeepEqual(launch[0].elements,launch[1].elements);
    assert.notDeepEqual(launch[0].elements,dwell[0].elements);
    for(const matrix of [...launch,...dwell]) {
      const box=new Box3(new Vector3(-.5,-.5,-.5),new Vector3(.5,.5,.5)).applyMatrix4(matrix);
      assert.ok(box.min.y>=-.67001);
    }
    assert.deepEqual(render(107).map(x=>x.elements),launch.map(x=>x.elements));
    assert.deepEqual(render(800).map(x=>x.elements),dwell.map(x=>x.elements));
    assert.deepEqual(render(107,true).map(x=>x.elements),dwell.map(x=>x.elements));
  } finally {for(const x of [scars,fragments]){x.geometry.dispose();x.material.dispose();}}
});

test("every rubble corner stays above the support floor throughout tumble",()=>{
  const model=new Object3D(),box=new Box3();
  for(const kind of ["pallet","chair","rail","bin","fixture"])for(let i=0;i<6;i++)for(const bend of [-2.1,-.56,0,.5,1.6,3.2])for(let age=0;age<=40;age++) {
    const p={};if(!debrisPose(p,{kind,bend,x:1,z:2,brokenAt:31},i,31+age,-.67))continue;
    model.position.set(p.x,p.y,p.z);model.rotation.set(p.rx,p.ry,p.rz);model.scale.set(p.sx,p.sy,p.sz);model.updateMatrix();
    box.min.set(-.5,-.5,-.5);box.max.set(.5,.5,.5);box.applyMatrix4(model.matrix);
    assert.ok(box.min.y>=-.67001,kind+" angle "+bend+" age "+age);
  }
});
