// tests/articulated-contact.test.js
// Measure the public fitted rigs through whole actions, including escape pulses.
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {Vector3} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {buildActor} from "../src/actors.js";
import {poseCard} from "../src/ensemble.js";
import {createMatch,step} from "../src/simulation.js";
import {throwTicks} from "../src/movebook.js";
import {throwStage} from "../src/performance.js";
import {supportGrip} from "../src/grip-fit.js";
import {segmentGap} from "../src/joint-constraints.js";
import {integrateLimb,projectLimbCapsule} from "../src/articulated-response.js";
import {insideTiming} from "../src/inside.js";
import {moves} from "../src/league.js";
import art from "../src/data/visuals.json" with {type:"json"};

const point=bone=>bone.getWorldPosition(new Vector3());
const match=options=>Object.assign(createMatch(options),{version:39});
const sources=new Map();
async function rig(id) {
  if(!sources.has(id)) {
    const bytes=await readFile(new URL("../public"+art.fighters[id].model,import.meta.url));
    sources.set(id,(await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),"")).scene);
  }
  return buildActor(id,sources.get(id));
}
function rigid(actor) {
  for(const c of actor.contacts)for(const chain of [c.arm,c.leg]) {
    assert.ok(Math.abs(point(chain.upper).distanceTo(point(chain.lower))-chain.first)<1e-6,"upper link stretched");
    assert.ok(Math.abs(point(chain.lower).distanceTo(point(chain.tip))-chain.second)<1e-6,"lower link stretched");
    const a=point(chain.lower).sub(point(chain.upper)).normalize();
    const b=point(chain.tip).sub(point(chain.lower)).normalize();
    const flex=Math.acos(Math.min(1,Math.max(-1,a.dot(b))));
    assert.ok(flex<=chain.limits.max+1e-6,"joint folded beyond its limit: "+flex);
  }
}

test("resting guards settle into a compact base on the actual roster rigs",async()=>{
  let span=0,floor=0;
  for(const id of ["chad","dale","atlas","chelsea","vex","holly_claw","wrecking_ball","mondo"]) {
    const actors=await Promise.all([id,"chad"].map(rig));
    try {
      const m=match({ids:[id,"chad"]});
      Object.assign(m.players[0],{x:0,z:-.65,angle:0,distance:4.38,gaitPhase:.71});
      Object.assign(m.players[1],{x:0,z:.65,angle:Math.PI});
      for(let tick=0;tick<30;tick++){m.tick=tick;poseCard(actors,m);}
      const a=actors[0];rigid(a);
      if(id==="mondo") {
        const wrap=a.bones.head.getObjectByName("Mondo · folded head wrap");
        assert.ok(wrap?.isMesh && wrap.parent===a.bones.head,"Mondo's fitted wrap must follow the posed head");
      }
      span=Math.max(span,point(a.contacts[0].leg.tip).distanceTo(point(a.contacts[1].leg.tip)));
      for(const c of a.contacts)floor=Math.max(floor,Math.abs(point(c.leg.tip).y-c.ankle.y));
    } finally {actors.forEach(a=>a.release());}
  }
  assert.ok(span<.64,"guard stance exceeds a usable base: "+span);
  assert.ok(floor<.006,"idle support boot floating: "+floor);
});

test("paired lifts use reachable separated support surfaces while keeping both boots under the carrier",async()=>{
  const metrics={grip:0,crown:Infinity,boot:0,hipStep:0};
  for(const ids of [["dale","chad"],["chelsea","atlas"],["atlas","chelsea"]]) {
    const actors=await Promise.all(ids.map(rig));
    try {
      for(const action of ["signature_dale","skyhook_throw","gorilla_press_slam","suplex"]) {
        const m=match({ids}),[f,p]=m.players,duration=throwTicks(action);
        Object.assign(f,{mode:"throw",action,duration,target:1,x:0,z:-.5,angle:0});
        Object.assign(p,{mode:"thrown",action,duration,target:0,x:0,z:.5,angle:Math.PI});
        let previous;
        for(let t=0;t<duration;t++) {
          step(m,[{},{}]);poseCard(actors,m);actors.forEach(rigid);
          const [a,b]=actors,u=throwStage(f),hip=point(b.bones.pelvis);
          if(previous && hip.distanceTo(previous)>metrics.hipStep){metrics.hipStep=hip.distanceTo(previous);metrics.hipAt=ids+" "+action+" "+t;}
          previous=hip;
          if(u<.30||u>.56)continue;
          metrics.crown=Math.min(metrics.crown,segmentGap(point(a.bones.head),hip,point(b.bones.chest)));
          for(let i=0;i<2;i++) {
            const c=a.contacts[i],target=new Vector3();
            if(supportGrip(target,a,b,f,i)) {
              const error=point(c.arm.tip).distanceTo(target);
              if(error>metrics.grip){metrics.grip=error;metrics.at=ids+" "+action+" "+t;}
            }
            const boot=Math.abs(point(c.leg.tip).y-c.ankle.y);
            if(boot>metrics.boot){metrics.boot=boot;metrics.bootAt=ids+" "+action+" "+t;}
          }
        }
      }
    } finally {actors.forEach(a=>a.release());}
  }
  console.log("Fitted lift support",metrics);
  assert.ok(metrics.grip<.18,"missing load contact: "+JSON.stringify(metrics));
  assert.ok(metrics.crown>.32,"carrier crown inside the receiving trunk");
  assert.ok(metrics.boot<.012,"carrier support boots float");
  assert.ok(metrics.hipStep<.27,"release snaps the hips");
});

test("rotated covers keep a planted post and leg hook through real escape taps",async()=>{
  const metrics={post:0,hook:0,knee:0,height:Infinity};let pulses=0,escapes=0;
  for(const ids of [["dale","chad"],["chelsea","atlas"],["atlas","chelsea"]]) {
    const actors=await Promise.all(ids.map(rig));
    try {
      for(const angle of [0,1.2,-2.1]) {
        const m=match({ids,venue:"yard"}),[f,p]=m.players;m.tick=1900;
        Object.assign(p,{x:0,z:0,angle,mode:"down",landed:true,hp:28,age:30,duration:320});
        Object.assign(f,{x:-Math.cos(angle)-.88*Math.sin(angle),z:Math.sin(angle)-.88*Math.cos(angle),angle:angle+Math.PI/2});
        for(let t=0;t<190;t++) {
          const tapping=m.pin?.age>7 && t%7===0;
          step(m,[t===3?{act:"action"}:{},tapping?{act:"action"}:{}]);poseCard(actors,m);
          if(tapping)pulses++;
          if(m.events.some(e=>e.type==="escape"&&e.label==="Kick-out" || e.type==="near-fall")){escapes++;break;}
          if(!m.pin?.age || actors[0].press.cross<.95)continue;
          const [a,b]=actors,side=a.press.side,index=side===1?0:1;
          actors.forEach(rigid);
          const hook=point(a.contacts[index].arm.tip).distanceTo(point(b.contacts[index].leg.lower));
          metrics.hook=Math.max(metrics.hook,hook);
          metrics.post=Math.max(metrics.post,Math.abs(point(a.contacts[1-index].arm.tip).y-.080));
          for(const c of a.contacts)metrics.knee=Math.max(metrics.knee,Math.abs(point(c.leg.lower).y-.108));
          metrics.height=Math.min(metrics.height,point(a.bones.head).y-point(b.bones.chest).y);
        }
      }
    } finally {actors.forEach(a=>a.release());}
  }
  console.log("Fitted cover support",metrics,{pulses,escapes});
  assert.ok(pulses>30 && escapes===9,"normal tap inputs must drive each escape");
  assert.ok(metrics.post<.085 && metrics.hook<.21,"a tap released the post or leg hook");
  assert.ok(metrics.knee<.10 && metrics.height>.26,"cover lost knee or head clearance");
});

test("articulated fall particles hit the floor, dissipate impulse and are independently seekable",async()=>{
  const options={time:.65,impulse:new Vector3(.7,.8,-.3),floor:0,first:.32,second:.30};
  const a=new Vector3(0,.18,0),b=new Vector3(-.30,.12,.08),c=new Vector3(-.5,.07,.29);
  const sample=integrateLimb(a,b,c,options),again=integrateLimb(a,b,c,options);
  assert.ok(sample.contacts>0,"the surface must actually arrest particles");
  assert.ok(sample.end.y>=.052 && sample.joint.y>=.052);
  assert.deepEqual(sample.end,again.end,"the sample must not depend on render history");
  const actors=await Promise.all(["chad","dale"].map(rig)),seek=await Promise.all(["chad","dale"].map(rig));
  const m=match({ids:["chad","dale"]}),f=m.players[1];
  Object.assign(f,{mode:"down",landed:true,duration:250,age:0,sell:{side:1,impulse:1.3}});
  let gap=0,low=Infinity,contacts=0;
  try {
    for(let age=0;age<=65;age++) {
      m.tick=2000+age;f.age=age;poseCard(actors,m);rigid(actors[1]);
      contacts+=actors[1].articulatedContacts??0;
      for(const c of actors[1].contacts)low=Math.min(low,point(c.arm.tip).y);
      if([13,28,47].includes(age)) {
        seek.forEach(a=>a.transition.tick=-99);poseCard(seek,m);
        for(const name of ["leftHand","rightHand","leftFoot","rightFoot"])
          gap=Math.max(gap,point(actors[1].bones[name]).distanceTo(point(seek[1].bones[name])));
      }
    }
  } finally {[...actors,...seek].forEach(a=>a.release());}
  assert.ok(contacts>0 && low>.045,"settling must retain floor contacts");
  assert.ok(gap<.012,"seeking changed the articulated response: "+gap);
});

test("two-handed object profiles keep both wrists on their handle spans through the contact beat",async()=>{
  const actors=await Promise.all(["dale","chad"].map(rig));
  let error=0,span=0;
  try {
    for(const [kind,style] of [["chair","chair_sweep"],["chair","chair_thrust"],["bin","bin_bash"],["bin","bin_overhead"]]) {
      const m=match({ids:["dale","chad"]}),f=m.players[0];
      m.objects=[{kind,owner:0,brokenAt:null}];
      Object.assign(f,{mode:"attack",action:"prop",age:0,duration:53,target:1,
        objectMove:{kind,style,side:-1,t:2000}});
      for(let age=0;age<=52;age++) {
        m.tick=2000+age;f.age=age;poseCard(actors,m);rigid(actors[0]);
        if(age<12||age>29)continue;
        const a=actors[0],left=point(a.contacts[0].arm.tip),right=point(a.contacts[1].arm.tip);
        error=Math.max(error,left.clone().lerp(right,.5).distanceTo(a.objectGrip.center));
        span=Math.max(span,Math.abs(left.distanceTo(right)-2*a.objectGrip.span));
      }
    }
  } finally {actors.forEach(a=>a.release());}
  assert.ok(error<.065 && span<.075,"heavy object detached from its two-hand grip: "+[error,span]);
});

test("released limbs follow the recorded impact axis instead of the receiver's facing",async()=>{
  const rows=[];
  for(const axis of [0,Math.PI]) {
    const actors=await Promise.all(["chad","dale"].map(rig));
    try {
      const m=match({ids:["chad","dale"]}),f=m.players[1];m.tick=2012;
      Object.assign(f,{mode:"down",landed:true,duration:250,age:12,angle:.6});
      m.events=[{t:2000,defender:1,impulse:1.3,side:1,axis}];
      poseCard(actors,m);rigid(actors[1]);
      rows.push(actors[1].contacts.map(c=>point(c.arm.tip)));
    } finally {actors.forEach(a=>a.release());}
  }
  const forward=rows[0].reduce((n,p)=>n+p.z,0)/2;
  const backward=rows[1].reduce((n,p)=>n+p.z,0)/2;
  assert.ok(forward-backward>.008,"opposite recorded blows lost their direction: "+[forward,backward]);
});

test("normal rear-switch inputs lead to fitted hand and knee contacts in both seats",async()=>{
  const actors=await Promise.all(["chad","dale"].map(rig));let gap=0,contacts=0;
  try {
    for(const seat of [0,1])for(const act of ["punch","kick"]) {
      const m=match({ids:["chad","dale"],mode:"online"}),f=m.players[seat],p=m.players[1-seat];
      Object.assign(f,{x:-.55,z:0,angle:Math.PI/2,stamina:100});
      Object.assign(p,{x:.55,z:0,angle:-Math.PI/2,stamina:100});
      const input=command=>seat?[{},command]:[command,{}];
      step(m,input({act:"grapple",pressId:1}));poseCard(actors,m);
      for(let t=0;t<23;t++){step(m,[{},{}]);poseCard(actors,m);}
      assert.equal(f.mode,"grip");
      step(m,input({act:"dodge",pressId:2}));poseCard(actors,m);
      for(let t=0;t<19;t++){step(m,[{},{}]);poseCard(actors,m);}
      assert.equal(f.rear,true);
      step(m,input({act,pressId:3}));poseCard(actors,m);
      const beat=f.inside;
      assert.ok(beat,"the physical press must commit an inside action");
      for(let t=0;t<insideTiming[beat.id].contact;t++) {
        step(m,[{},{}]);poseCard(actors,m);
      }
      assert.equal(f.inside.outcome,"hit");contacts++;
      actors.forEach(rigid);
      const c=actors[seat].contacts[beat.side>0?1:0],tip=point(act==="kick"?c.leg.lower:c.arm.tip);
      const receiver=actors[1-seat];
      const measured=segmentGap(tip,point(receiver.bones.pelvis),point(receiver.bones.chest));
      gap=Math.max(gap,measured);
    }
  } finally {actors.forEach(a=>a.release());}
  assert.equal(contacts,4);
  assert.ok(gap<.24,"rear inside arc misses the back-side torso: "+gap);
});

test("scored sidestep hooks stay fitted on both sides when cold-seeking the simultaneous-contact frame",async()=>{
  for(const [id,side] of [["gil",1],["britt",-1]]) {
    const actors=await Promise.all([id,"vex"].map(rig));
    try {
      for(const animate of [false,true]) {
        const m=match({ids:[id,"vex"]}),[f,p]=m.players;
        Object.assign(f,{x:-.7,z:0,angle:Math.PI/2});Object.assign(p,{x:.7,z:0,angle:-Math.PI/2});
        for(let t=0;t<20&&!f.hit;t++) {
          step(m,[t?{}:{act:"punch",x:side},{z:side,guard:false}]);
          if(animate)poseCard(actors,m);
        }
        const contact=m.events.findLast(e=>e.attacker===f.slot && e.defender===p.slot && e.outcome==="hit");
        assert.equal(f.hit,true);assert.ok(contact,"the hook needs a confirmed contact");
        assert.equal(contact.move,f.action);assert.equal(contact.t,m.tick);
        if(!animate){actors.forEach(a=>{a.transition.tick=-99;a.lastGround=null;});poseCard(actors,m);}
        const wrist=point(actors[0].contacts[side>0?1:0].arm.tip),head=point(actors[1].bones.head);
        assert.ok(wrist.distanceTo(head)<.23,"planting lowered the shoulder out of contact: "+wrist.distanceTo(head));
        actors.forEach(rigid);
      }
    } finally {actors.forEach(a=>a.release());}
  }
});

test("five same-ID action instances retain five visible jab extension and recovery cycles at 60, 30 and 20 Hz",async()=>{
  const metrics=[];
  for(const stride of [1,2,3]) {
    const actors=await Promise.all(["chad","dale"].map(rig));
    try {
      const m=match({ids:["chad","dale"]}),[f,p]=m.players;
      Object.assign(f,{x:0,z:-.55,angle:0});Object.assign(p,{x:0,z:.55,angle:Math.PI});
      for(let t=-12;t<0;t++){m.tick=2000+t;poseCard(actors,m);}
      const wind=Math.ceil(60*moves.jab.anticipationDuration),period=38;
      const cycles=Array.from({length:5},()=>({low:Infinity,high:-Infinity,last:Infinity,peakAt:0}));
      for(let t=0;t<period*5;t+=stride) {
        const index=Math.floor(t/period),age=t%period;
        m.tick=2000+t;
        Object.assign(f,{mode:"attack",action:"jab",duration:period,age,target:1,chain:1,hit:age>=wind,
          actionInstance:index+1,actionStartedAt:2000+index*period,actionPressId:index+1});
        poseCard(actors,m);
        const hand=point(actors[0].contacts[1].arm.tip);actors[0].root.worldToLocal(hand);
        const cycle=cycles[index];cycle.low=Math.min(cycle.low,hand.z);
        if(hand.z>cycle.high){cycle.high=hand.z;cycle.peakAt=age;}
        if(age>=period-5)cycle.last=Math.min(cycle.last,hand.z);
      }
      for(const c of cycles) {
        assert.ok(c.high-c.low>.16,"jab anticipation/extension aliased at "+stride+" ticks: "+JSON.stringify(c));
        assert.ok(c.high-c.last>.14,"jab recovery vanished at "+stride+" ticks: "+JSON.stringify(c));
      }
      metrics.push({hz:60/stride,cycles:cycles.map(c=>({travel:c.high-c.low,recovery:c.high-c.last,peakAt:c.peakAt}))});
    } finally {actors.forEach(a=>a.release());}
  }
  console.log("Repeated jab render cycles",JSON.stringify(metrics));
});

test("a centered forearm resolves to its own side instead of sitting inside the torso",()=>{
  for(const heading of [0,.6,1.2,Math.PI/2]) {
    const flank=new Vector3(Math.cos(heading),0,-Math.sin(heading));
    const a=new Vector3(0,.18,0),b=new Vector3(Math.sin(heading)*.42,.18,Math.cos(heading)*.42);
    const center=a.clone().lerp(b,.5),left=center.clone(),right=center.clone();
    projectLimbCapsule(left,a,b,.18,.18,flank.clone().negate());
    projectLimbCapsule(right,a,b,.18,.18,flank);
    assert.ok(left.clone().sub(center).dot(flank)<-.17 && right.clone().sub(center).dot(flank)>.17);
    for(const point of [left,right]) {
      assert.ok(Math.abs(segmentGap(point,a,b)-.18)<1e-9);
      assert.equal(point.y,center.y);
    }
  }
});

test("settled wrist clears the body in the support plane without a bounce",()=>{
  const low=.052,a=new Vector3(-.20,.12,-.11),b=new Vector3(.22,.12,.14);
  const hand=a.clone().lerp(b,.55);hand.y=low;
  const copy=hand.clone(),preferred=new Vector3(-.25,0,.42);
  projectLimbCapsule(hand,a,b,.18,low,preferred);
  projectLimbCapsule(copy,a,b,.18,low,preferred);
  assert.equal(hand.y,low);
  assert.ok(Math.abs(segmentGap(hand,a,b)-.18)<1e-9);
  assert.deepEqual(hand,copy,"seek and normal playback must choose the same arm side");
  const clear=hand.clone();
  projectLimbCapsule(hand,a,b,.18,low,preferred);
  assert.ok(hand.distanceTo(clear)<1e-9,"repeated contact correction may not accumulate drift");
});
