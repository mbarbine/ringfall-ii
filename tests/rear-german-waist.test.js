import assert from "node:assert/strict";
import test from "node:test";
import {Object3D,Vector3} from "three";
import {lockHands} from "../src/contact.js";
import {createMatch,step} from "../src/simulation.js";
import {throwStage} from "../src/performance.js";
import {rearGermanWaist} from "../src/rear-german-waist.js";

test("the committed rear waist catch samples a continuous load and two distinct hand releases",()=>{
 for(const side of [-1,1]){
  const start=rearGermanWaist(0,side,true);
  assert.deepEqual(start,{x:side*.175,y:.17,z:.065,weight:1});
  const early=rearGermanWaist(.70,side,true),late=rearGermanWaist(.70,-side,false);
  assert.ok(early.weight<.2 && late.weight>.6);
  assert.equal(rearGermanWaist(.75,side,true).weight,0);
  assert.ok(rearGermanWaist(.75,-side,false).weight>0);
  assert.equal(rearGermanWaist(.83,-side,false).weight,0);
 }
});
function stand() {
 const root=new Object3D(),pelvis=new Object3D();root.add(pelvis);
 pelvis.position.y=1;
 const contacts=[-1,1].map(side=>{
  const upper=new Object3D(),lower=new Object3D(),tip=new Object3D();
  root.add(upper);upper.add(lower);lower.add(tip);
  upper.position.set(side*.2,1.35,0);lower.position.set(0,-.30,.15);tip.position.set(0,-.18,.27);
  return {side,arm:{upper,lower,tip,first:lower.position.length(),second:tip.position.length(),limits:{min:.02,max:2.7}}};
 });
 return {root,bones:{pelvis},contacts,rules:39,motion:{lead:-1}};
}

test("both seats reach the actual rear German suplex and let both hands go before the confirmed landing",()=>{
 for(const seat of [0,1]){
  const m=createMatch({rules:39,ids:["chad","dale"],closeStart:true}),a=m.players[seat],p=m.players[1-seat];
  let id=0;
  const frame=(act)=>step(m,{[seat]:act==null?{}:{act,pressId:++id},[1-seat]:{}});
  frame("grapple");assert.equal(a.mode,"grip");
  for(let i=0;i<20&&m.tick<(a.gripReadyAt??0);i++)frame();
  frame("dodge");assert.ok(a.rear&&p.rear);
  for(let i=0;i<30&&a.age<19;i++)frame();
  frame("throw");
  for(let i=0;i<15&&a.mode==="grip";i++)frame();
  assert.equal(a.action,"german_suplex");
  const actor=stand(),partner=stand();
  let leadTick=null,trailTick=null,previous=[1,1],fitted=false,released=false;
  for(let i=0;i<130&&a.mode==="throw";i++){
    const before=JSON.stringify(m),u=throwStage(a);
    const weights=[rearGermanWaist(u,-1,true).weight,rearGermanWaist(u,1,false).weight];
    for(const [rig,fighter] of [[actor,a],[partner,p]]){
     rig.root.position.set(fighter.x,0,fighter.z);
     rig.root.rotation.y=fighter.angle;
     for(const {arm} of rig.contacts){arm.upper.quaternion.identity();arm.lower.quaternion.identity();}
     rig.root.updateMatrixWorld(true);
    }
    const initial=actor.contacts.map(c=>c.arm.tip.getWorldPosition(new Vector3()));
    lockHands(actor,a,partner);
    const distance=actor.contacts.map((c,j)=>c.arm.tip.getWorldPosition(new Vector3()).distanceTo(initial[j]));
    if(u<.5&&distance.some(d=>d>.05))fitted=true;
    if(u>=.75&&u<.82){assert.ok(distance[0]<1e-8,"the released lead hand is no longer fitted");if(distance[1]>1e-6)released=true;}
    assert.equal(JSON.stringify(m),before);
    assert.ok(previous.every((n,idx)=>weights[idx]<=n+1e-9));
    previous=weights;
    if(weights[0]===0&&leadTick==null)leadTick=m.tick;
    if(weights[1]===0&&trailTick==null)trailTick=m.tick;
    frame();
  }
  const hit=m.events.find(e=>e.move==="german_suplex"&&e.outcome==="hit");
  assert.ok(hit && leadTick!=null && trailTick!=null && leadTick<trailTick && trailTick<hit.t);
  assert.ok(fitted&&released,"production solver grips first and releases left before right");
 }
});
