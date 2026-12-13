// tests/paired-pose.test.js
// Contact checks use the fitted production skeletons and normal match inputs.
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {Line3,Vector3} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {buildActor} from "../src/actors.js";
import {poseCard} from "../src/ensemble.js";
import {createMatch,step} from "../src/simulation.js";
import {throwTicks} from "../src/movebook.js";
import {throwStage} from "../src/performance.js";
import art from "../src/data/visuals.json" with {type:"json"};

// Keep the new fitting rule explicit even when measuring an older source snapshot.
const match=options=>Object.assign(createMatch(options),{version:21});
const point=bone=>bone.getWorldPosition(new Vector3());
const gap=(p,a,b)=>new Line3(a,b).closestPointToPoint(p,true,new Vector3()).distanceTo(p);
async function rig(id) {
  const bytes=await readFile(new URL("../public"+art.fighters[id].model,import.meta.url));
  const data=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
  return buildActor(id,(await new GLTFLoader().parseAsync(data,"")).scene);
}
function rigid(actor) {
  for(const c of actor.contacts)for(const chain of [c.arm,c.leg]) {
    assert.ok(Math.abs(point(chain.upper).distanceTo(point(chain.lower))-chain.first)<1e-5);
    assert.ok(Math.abs(point(chain.lower).distanceTo(point(chain.tip))-chain.second)<1e-5);
  }
}

test("a collar tie controls a neck and arm while the receiver peels and posts with planted support",async()=>{
  const metrics={neck:0,peel:0,post:0,feet:0};
  for(const ids of [["chad","dale"],["chelsea","atlas"],["atlas","chelsea"]]) {
    const actors=await Promise.all(ids.map(rig));
    try {
      for(const angle of [0,-2.3]) {
        const m=match({ids}),[a,b]=m.players;
        Object.assign(a,{x:-.515*Math.sin(angle),z:-.515*Math.cos(angle),angle});
        Object.assign(b,{x:-a.x,z:-a.z,angle:angle+Math.PI});
        for(let t=-12;t<=28;t++) {
          step(m,[t===0?{act:"grapple"}:{},{}]);poseCard(actors,m);
          actors.forEach(rigid);
          if(t<17)continue;
          const [owner,receiver]=actors,collar=owner.motion.lead<0?0:1;
          const controlling=owner.contacts[collar].arm;
          const peeling=receiver.contacts[1-collar].arm;
          const posting=receiver.contacts[collar].arm;
          metrics.neck=Math.max(metrics.neck,point(controlling.tip).distanceTo(point(receiver.bones.head)));
          metrics.peel=Math.max(metrics.peel,gap(point(peeling.tip),point(controlling.lower),point(controlling.tip)));
          metrics.post=Math.max(metrics.post,point(posting.tip).distanceTo(point(owner.contacts[1-collar].arm.upper)));
          for(const actor of actors)for(const c of actor.contacts)
            metrics.feet=Math.max(metrics.feet,Math.abs(point(c.leg.tip).y-c.ankle.y));
        }
        assert.equal(a.mode,"grip");assert.equal(b.mode,"held");
      }
    } finally {actors.forEach(a=>a.release());}
  }
  console.log("Collar contacts",metrics);
  assert.ok(metrics.neck<.23,"neck control "+metrics.neck);
  assert.ok(metrics.peel<.13,"forearm peel "+metrics.peel);
  assert.ok(metrics.post<.15,"shoulder post "+metrics.post);
  assert.ok(metrics.feet<.006,"support ankle "+metrics.feet);
});

test("the named top-rope elbow loads the elbow on the receiver without stretching or unsupported boots",async()=>{
  const metrics={elbow:0,hipStep:0,clearance:Infinity,foot:Infinity};
  for(const ids of [["chad","dale"],["chelsea","atlas"],["atlas","chelsea"]]) {
    const actors=await Promise.all(ids.map(rig));
    try {
      const m=match({ids}),[a,b]=m.players;
      Object.assign(a,{mode:"perched",age:35,x:0,z:-3,angle:0});
      Object.assign(b,{x:0,z:0,angle:Math.PI,mode:"down",age:30,duration:250,landed:true});
      poseCard(actors,m);step(m,[{act:"punch"},{}]);
      assert.equal(a.action,"aerial_elbow");
      let previous;
      while(a.mode==="attack") {
        const before=structuredClone(m);poseCard(actors,m);assert.deepEqual(m,before);
        const [owner,receiver]=actors;
        const pelvis=point(owner.bones.pelvis);
        if(previous) {
          const travel=pelvis.distanceTo(previous);
          if(travel>metrics.hipStep) {
            metrics.hipStep=travel;metrics.hipAt=ids.join("/")+" age "+a.age;
          }
        }
        previous=pelvis;
        actors.forEach(rigid);
        if(a.age>=29 && a.age<=53) {
          assert.ok(a.airFrom.connected);
          const trunk=[point(receiver.bones.pelvis),point(receiver.bones.chest)];
          const elbow=owner.contacts[owner.motion.lead<0?0:1].arm.lower;
          metrics.elbow=Math.max(metrics.elbow,gap(point(elbow),...trunk));
          for(const bone of [owner.bones.pelvis,owner.bones.chest,owner.bones.head])
            metrics.clearance=Math.min(metrics.clearance,gap(point(bone),...trunk));
          for(const c of owner.contacts)metrics.foot=Math.min(metrics.foot,point(c.leg.tip).y);
        }
        step(m,[{},{}]);
      }
      const hit=m.events.find(e=>e.type==="dive-hit");
      assert.equal(hit.label,"Neon Drop Elbow");
      assert.ok(b.hp<100);
    } finally {actors.forEach(a=>a.release());}
  }
  console.log("Paired elbow landing",metrics);
  assert.ok(metrics.elbow<.23,"elbow contact "+metrics.elbow);
  assert.ok(metrics.clearance>.27,"torso clearance "+metrics.clearance);
  assert.ok(metrics.foot>.08,"boot below canvas "+metrics.foot);
  assert.ok(metrics.hipStep<.30,"pelvis discontinuity "+metrics.hipStep);
});

test("rack, press, lariat and turning lifts keep the carrier's crown outside the receiving trunk",async()=>{
  const metrics={crown:Infinity,hips:0,hands:0};
  for(const ids of [["chad","atlas"],["chelsea","atlas"]]) {
    const actors=await Promise.all(ids.map(rig));
    try {
      for(const action of ["lariat_driver","death_valley_driver","gorilla_press_slam","side_toss"]) {
        const m=match({ids}),[a,b]=m.players,duration=throwTicks(action);
        Object.assign(a,{x:-.5,z:0,angle:Math.PI/2,mode:"throw",action,duration,target:1});
        Object.assign(b,{x:.5,z:0,angle:-Math.PI/2,mode:"thrown",action,duration,target:0});
        let previous;
        for(let t=0;t<duration;t++) {
          step(m,[{},{}]);poseCard(actors,m);actors.forEach(rigid);
          const [owner,receiver]=actors,hip=point(receiver.bones.pelvis),stage=throwStage(b);
          if(previous && hip.distanceTo(previous)>metrics.hips) {
            metrics.hips=hip.distanceTo(previous);metrics.hipAt=ids.join("/")+" "+action+" age "+b.age;
          }
          previous=hip;
          if(stage<.2||stage>.75)continue;
          const crown=point(owner.bones.head),chest=point(receiver.bones.chest);
          metrics.crown=Math.min(metrics.crown,gap(crown,hip,chest));
          if(action!=="lariat_driver" && stage>.33 && stage<.48)for(const c of owner.contacts)
            metrics.hands=Math.max(metrics.hands,gap(point(c.arm.tip),hip,chest));
        }
      }
    } finally {actors.forEach(a=>a.release());}
  }
  console.log("Supported lifts",metrics);
  assert.ok(metrics.crown>.31,"carrier crown inside trunk "+metrics.crown);
  assert.ok(metrics.hips<.25,"receiver discontinuity "+metrics.hips);
  assert.ok(metrics.hands<.25,"unsupported grip "+metrics.hands);
});

test("confirmed fall impulses drive separate joint reactions, settle on the mat and reproduce on seek",async()=>{
  const ids=["chad","dale"];
  const live=await Promise.all(ids.map(rig)),weak=await Promise.all(ids.map(rig)),seek=await Promise.all(ids.map(rig));
  const m=match({ids}),[a,b]=m.players,action="lariat_driver",duration=throwTicks(action);
  Object.assign(a,{x:-.5,z:0,angle:Math.PI/2,mode:"throw",action,duration,target:1});
  Object.assign(b,{x:.5,z:0,angle:-Math.PI/2,mode:"thrown",action,duration,target:0});
  const metrics={hand:0,boot:0,handFloor:Infinity,bootFloor:Infinity,settled:Infinity,seek:0,lariatStep:0};
  let previous;
  try {
    while(b.mode==="thrown") {
      step(m,[{},{}]);poseCard(live,m);
      const hip=point(live[1].bones.pelvis);
      if(previous)metrics.lariatStep=Math.max(metrics.lariatStep,hip.distanceTo(previous));
      previous=hip;
    }
    const event=m.events.findLast(e=>e.defender===1&&e.type==="throw");
    assert.ok(event.impulse>1,"a real throw event supplies the impulse");
    for(let age=0;age<=64;age++) {
      const softer=structuredClone(m);
      softer.events.findLast(e=>e.n===event.n).impulse*=.25;
      poseCard(live,m);poseCard(weak,softer);
      rigid(live[1]);
      let hand=0,boot=0;
      for(const side of ["left","right"]) {
        hand=Math.max(hand,point(live[1].bones[side+"Hand"]).distanceTo(point(weak[1].bones[side+"Hand"])));
        boot=Math.max(boot,point(live[1].bones[side+"Foot"]).distanceTo(point(weak[1].bones[side+"Foot"])));
        metrics.handFloor=Math.min(metrics.handFloor,point(live[1].bones[side+"Hand"]).y);
        metrics.bootFloor=Math.min(metrics.bootFloor,point(live[1].bones[side+"Foot"]).y);
      }
      metrics.hand=Math.max(metrics.hand,hand);metrics.boot=Math.max(metrics.boot,boot);
      if(age===64)metrics.settled=Math.max(hand,boot);
      if([9,17,27].includes(age)) {
        for(const actor of seek)actor.transition.tick=-99;
        poseCard(seek,structuredClone(m));
        for(const name of ["head","leftHand","rightHand","leftFoot","rightFoot"])
          metrics.seek=Math.max(metrics.seek,point(live[1].bones[name]).distanceTo(point(seek[1].bones[name])));
      }
      step(m,[{},{}]);
    }
  } finally { [...live,...weak,...seek].forEach(a=>a.release()); }
  console.log("Damped fall reaction",metrics);
  assert.ok(metrics.hand>.025&&metrics.hand<.23,"impulse should visibly move a hand within bounds");
  assert.ok(metrics.boot>.015&&metrics.boot<.20,"knees should respond separately within bounds");
  assert.ok(metrics.handFloor>.045&&metrics.bootFloor>.08,"endpoints must stay above the canvas");
  assert.ok(metrics.settled<.002,"the impulse must settle before recovery");
  assert.ok(metrics.seek<1e-7,"replay seeks must sample the same secondary pose");
  assert.ok(metrics.lariatStep<.22,"the short takedown must not use a high lift's abrupt drop");
});

test("the knee takedown drives a raised knee while the lariat uses its leading arm",async()=>{
  const metrics={knee:0,arm:0,bootLift:Infinity,support:0};
  for(const ids of [["chad","dale"],["chelsea","atlas"],["atlas","chelsea"]]) {
    const actors=await Promise.all(ids.map(rig));
    try {
      for(const action of ["v_trigger_knee","lariat_driver"]) {
        const m=match({ids}),[a,b]=m.players,duration=throwTicks(action);
        Object.assign(a,{x:-.5,z:0,angle:Math.PI/2,mode:"throw",action,duration,target:1});
        Object.assign(b,{x:.5,z:0,angle:-Math.PI/2,mode:"thrown",action,duration,target:0});
        while(a.age<10) {step(m,[{},{}]);poseCard(actors,m);}
        const [owner,receiver]=actors,lead=owner.motion.lead<0?0:1,c=owner.contacts[lead];
        const trunk=[point(receiver.bones.pelvis),point(receiver.bones.chest)];
        if(action==="v_trigger_knee") {
          metrics.knee=Math.max(metrics.knee,gap(point(c.leg.lower),...trunk));
          metrics.bootLift=Math.min(metrics.bootLift,point(c.leg.tip).y-c.ankle.y);
          const support=owner.contacts[1-lead];
          metrics.support=Math.max(metrics.support,Math.abs(point(support.leg.tip).y-support.ankle.y));
        } else metrics.arm=Math.max(metrics.arm,gap(point(c.arm.tip),...trunk));
        actors.forEach(rigid);
      }
    } finally {actors.forEach(a=>a.release());}
  }
  console.log("Selected takedown limb",metrics);
  assert.ok(metrics.knee<.27&&metrics.arm<.27,"selected limb must meet the upper body");
  assert.ok(metrics.bootLift>.24,"knee strike must visibly leave the canvas");
  assert.ok(metrics.support<.006,"the other boot carries the weight");
});
