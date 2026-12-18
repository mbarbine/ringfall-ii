import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {Vector3} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {runPose} from "../src/drive-pose.js";
import {createMatch,step} from "../src/simulation.js";
import {buildActor} from "../src/actors.js";
import {poseCard} from "../src/ensemble.js";
import art from "../src/data/visuals.json" with {type:"json"};

const wind=16/60;
const poseAt=(id,out,rules,side=1)=>runPose(id,side,1+out/wind,out,1.06,0,out>=0,rules);

test("diving forearm feet take off and touch down with continuous velocity",()=>{
  const id="diving_forearm", h=1e-4;
  for(const boundary of [-.16,-.115,.155,.285]) {
    const low=poseAt(id,boundary-h,39).flight, seam=poseAt(id,boundary,39).flight;
    const high=poseAt(id,boundary+h,39).flight;
    assert.ok(Math.abs((high-2*seam+low)/h)<.055,"flight slope at "+boundary);
  }
  assert.equal(poseAt(id,-.16,39).flight,0);
  assert.equal(poseAt(id,.285,39).flight,0);
  assert.ok(poseAt(id,.045,39).flight>.95);
  const left=poseAt(id,.03,39,-1),right=poseAt(id,.03,39);
  assert.equal(left.roll,-right.roll);
  assert.equal(left.lift,right.lift);
});

test("the forearm keeps the same contact pose and other running moves keep their timing",()=>{
  for(const out of [0,.033,.06])
    assert.deepEqual(poseAt("diving_forearm",out,39),poseAt("diving_forearm",out,38));
  for(const id of ["running_uppercut","spear","rebound","jumping_knee"])
    for(const out of [-.15,0,.16,.33,.45])
      assert.deepEqual(poseAt(id,out,39),poseAt(id,out,38),id);
  const modern=poseAt("diving_forearm",.30,39),legacy=poseAt("diving_forearm",.30,38);
  assert.ok(modern.pitch<legacy.pitch-.05);
  assert.equal(modern.reach,legacy.reach);
});

test("fitted forearm connects on the authored tick, then recovers without a second lurch",async()=>{
  const actors=[];
  try {
    for(const id of ["chad","dale"]) {
      const bytes=await readFile(new URL("../public"+art.fighters[id].model,import.meta.url));
      const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),"");
      actors.push(buildActor(id,scene));
    }
    const m=createMatch({rules:39,venue:"dome"}),[f,p]=m.players;
    Object.assign(f,{x:0,z:0,angle:0,runTicks:25,vx:0,vz:5,stamina:90});
    Object.assign(p,{x:0,z:1.94,angle:Math.PI});
    poseCard(actors,m);
    step(m,[{act:"punch",run:true,z:1},{}]);
    assert.equal(f.action,"diving_forearm");
    let air=0, contact=null, lean=0;
    const v=new Vector3(), w=new Vector3();
    const a=actors[0];
    for(let i=0;i<61;i++) {
      poseCard(actors,m);
      const soles=a.contacts.map(c=>c.leg.tip.getWorldPosition(v).y-c.ankle.y);
      if(f.mode==="attack"){
        air=Math.max(air,Math.min(...soles));
        if(f.age===16 && f.hit) {
          const hand=a.contacts[a.strikeSide<0?0:1].arm.tip.getWorldPosition(v);
          contact=hand.distanceTo(actors[1].bones.chest.getWorldPosition(w));
        }
        if(f.age>=34 && f.age<=38) {
          lean=Math.max(lean, a.bones.head.getWorldPosition(v).z-a.bones.pelvis.getWorldPosition(w).z);
          assert.ok(Math.max(...soles.map(Math.abs))<.012,"both boots replant");
        }
      }
      step(m,[{},{}]);
    }
    const hits=m.events.filter(e=>e.move==="diving_forearm"&&e.outcome==="hit");
    assert.deepEqual(hits.map(e=>e.t),[17]);
    assert.ok(air>.25 && contact>.07 && contact<.30,"lift and visible contact preserved");
    assert.ok(lean>.02 && lean<.155,"head comes back over the pelvis at touchdown: "+lean);
    assert.equal(f.mode,"ready");
  } finally {
    actors.forEach(a=>a.release());
  }
});
