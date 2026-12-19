import test from "node:test";
import assert from "node:assert/strict";
import {Object3D,Vector3} from "three";
import {headbuttOffset} from "../src/headbutt-contact.js";
import {strikeContact} from "../src/contact.js";
import {createMatch,step} from "../src/simulation.js";

test("close headbutt clearance rises and falls without a pose discontinuity",()=>{
 for(const guard of [false,true]) {
  const sample=t=>headbuttOffset(new Vector3(.03,.06,-.05),t,true,guard);
  assert.equal(sample(.2).length(),0);
  assert.ok(sample(1).z<-.24);
  assert.equal(sample(1.95).length(),0);
  let previous=sample(.2);
  for(let phase=.21;phase<=1.96;phase+=.01){
   const pose=sample(phase);
   assert.ok(pose.distanceTo(previous)<.014);
   previous=pose;
  }
 }
 const offLine=headbuttOffset(new Vector3(.42,.21,.72),.9,false,false);
 assert.equal(offLine.length(),0,"a non-contact swing must not lunge");
});

function rig() {
 const root=new Object3D(),pivot=new Object3D(),head=new Object3D();
 root.add(pivot);pivot.add(head);head.position.y=1.65;
 return {root,pivot,bones:{head},contacts:[],rules:39,transition:{}};
}
test("actual headbutt attack feeds bounded contact correction through the production rig entry",()=>{
 for(const guard of [false,true]) {
  const m=createMatch({rules:39,closeStart:true,ids:["chad","dale"]}),[f,p]=m.players;
  Object.assign(f,{x:0,z:0,angle:0});
  Object.assign(p,{x:0,z:.57,angle:Math.PI});
  step(m,[{act:"headbutt",pressId:1},{guard}]);
  assert.equal(f.action,"headbutt");
  const actor=rig(),partner=rig();
  let previous=0,peak=0,maxStep=0;
  for(let n=0;n<75&&f.mode==="attack";n++){
    actor.root.position.set(f.x,0,f.z);
    actor.root.rotation.y=f.angle;
    // Reproduce an over-close authored upper body while keeping root
    // distance authoritative; the fitter may only change the rig.
    actor.pivot.position.set(0,0,.55);
    partner.root.position.set(p.x,0,p.z);
    partner.pivot.position.z=f.z+.59-p.z;
    actor.transition={tick:m.tick,action:f.action,age:f.age};
    const before=JSON.stringify(m);
    strikeContact(actor,f,partner,p);
    assert.equal(JSON.stringify(m),before);
    const correction=actor.pivot.position.z-.55;
    peak=Math.max(peak,Math.abs(correction));
    maxStep=Math.max(maxStep,Math.abs(correction-previous));previous=correction;
    step(m,[{},{guard}]);
  }
  assert.ok(peak>.12&&peak<=.321,`peak ${peak}`);
  assert.ok(maxStep<.15,`step ${maxStep}`);
  assert.equal(previous,0);
  assert.ok(m.events.some(e=>e.move==="headbutt"&&e.outcome===(guard?"block":"hit")));
 }
});
