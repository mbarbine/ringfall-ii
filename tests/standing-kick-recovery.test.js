import test from "node:test";
import assert from "node:assert/strict";
import {Quaternion,Vector3} from "three";
import {poseCard} from "../src/ensemble.js";
import {segmentGap} from "../src/joint-constraints.js";
import {packFrame,readFrame,sampleFrame} from "../src/broadcast.js";
import {createMatch} from "../src/simulation.js";
import {equipmentPolicy} from "../src/held-combat.js";
import {meshPolicy} from "../src/support-map.js";
import {setupGuardTake} from "../tools/guard-take.mjs";
import {fittedActor,preload} from "../tools/grip-continuity.mjs";

const point=bone=>bone.getWorldPosition(new Vector3());
const action="freight_front_kick";
const options={equipmentPolicy,traversal:meshPolicy};

// Read the body mesh actually skinned to this boot, after the final
// hinge and chamber passes. Check all of its dominant foot weights.
function bootSurface(actor,tip){
  const mesh=actor.surfaces[0].mesh;
  const joint=mesh.skeleton.bones.indexOf(tip),indices=[];
  const {skinIndex,skinWeight}=mesh.geometry.attributes;
  const drawn=mesh.geometry.index ? new Set(mesh.geometry.index.array) : null;
  for(let i=0;i<skinIndex.count;i++){
    if(drawn && !drawn.has(i))continue;
    for(let j=0;j<4;j++)if(skinIndex.getComponent(i,j)===joint && skinWeight.getComponent(i,j)>.5){
      indices.push(i);
      break;
    }
  }
  assert(indices.length>=12,"measurable fitted boot");
  return ()=>{
    actor.root.updateMatrixWorld(true);
    mesh.skeleton.update();
    return indices.map(i=>mesh.getVertexPosition(i,new Vector3()).applyMatrix4(mesh.matrixWorld));
  };
}
const maxStep=(a,b)=>a.reduce((n,p,i)=>Math.max(n,p.distanceTo(b[i])),0);

// The defender walks into the last part of the active window. Only the
// opening is staged. The scorer and next accepted input use real commands.
function record(seat,guard,range,delay,ids,policy={}){
  const rotation=seat?-Math.PI/2:Math.PI/2;
  const {m,a,advance,impact}=setupGuardTake([action,guard?"cover":"open","kick",0,-1],
    {seat,rotation,range,ids,options:{...options,...policy}});
  const frames=[];
  assert.equal(a.action,action);
  while(m.tick<impact+30){
    frames.push(structuredClone(m));
    if(a.actionPressId===2)break;
    const close=m.tick>=impact+delay;
    advance({guard,x:close?-Math.sin(rotation):0,z:close?-Math.cos(rotation):0},
      a.mode==="ready"?{act:"punch",pressId:2}:{});
  }
  const ready=frames.find(frame=>frame.players[seat].mode==="ready");
  assert.equal(ready?.tick,impact+21);
  assert.equal(a.actionPressId,2);
  assert.equal(a.actionStartedAt,ready.tick+1);
  assert.equal(a.mode,"attack");
  return {frames,impact,ready:ready.tick};
}

for(const seat of [0,1])for(const [guard,range,delay,ids] of [
  [false,1.84,2,["chad","dale"]],
  [true,1.76,1,["chad","dale"]],
  [true,1.76,1,["wrecking_ball","chelsea"]],
]){
  const result=guard?"block":"hit";
  test(ids[0]+" late Freight "+result+" lands before the next action, seat "+seat,async()=>{
    const {frames,impact,ready}=record(seat,guard,range,delay,ids);
    await preload(ids);
    const cast=frames[0].players.map(f=>fittedActor(f.id)),actor=cast[seat],target=cast[1-seat];
    let foot,last,contact,surface;
    function sample(frame){
      const before=JSON.stringify(frame);
      poseCard(cast,frame);
      assert.equal(JSON.stringify(frame),before,"pose changed the match");
      foot??=actor.contacts.find(c=>c.side===actor.kickingSide);
      const {leg}=foot;
      const hip=point(leg.upper),knee=point(leg.lower),ankle=point(leg.tip);
      const boot=leg.tip.getWorldQuaternion(new Quaternion());
      const label="tick "+frame.tick;
      assert(Math.abs(hip.distanceTo(knee)-leg.first)<1e-6,label+" thigh length");
      assert(Math.abs(knee.distanceTo(ankle)-leg.second)<1e-6,label+" shin length");
      const bend=knee.clone().sub(hip).angleTo(ankle.clone().sub(knee));
      assert(bend>=leg.limits.min-1e-6 && bend<=leg.limits.max+1e-6,label+" knee limits");
      if(frame.tick>=impact && frame.tick<ready){
        const support=actor.contacts.find(c=>c!==foot);
        assert(point(support.leg.tip).distanceTo(support.placed)<1e-5,label+" support slipped");
      }
      surface??=bootSurface(actor,leg.tip);
      const skin=frame.tick>=ready-7 ? surface() : null;
      if(skin && frame.tick<=ready)
        assert(skin.every(p=>p.y>=actor.root.position.y-.001),label+" visible boot through mat");
      return {ankle,knee,boot,skin};
    }
    try{
      for(const frame of frames){
        const pose=sample(frame);
        const event=frame.events.find(e=>e.t===frame.tick&&e.move===action&&e.attacker===seat&&e.outcome);
        if(event){
          assert(!contact,"duplicate resolution");
          contact=event;
          const gap=guard?Math.min(...target.contacts.map(c=>point(c.arm.tip).distanceTo(pose.ankle))):
            segmentGap(pose.ankle,point(target.bones.pelvis),point(target.bones.chest));
          assert(guard?Math.abs(gap-.095)<1e-5:Math.abs(gap-.135)<.002,"scored landmark");
        }
        if(contact && last){
          const label="tick "+frame.tick;
          const step=pose.ankle.distanceTo(last.ankle);
          const plant=frame.tick===ready;
          assert(step<(plant ? .06 : .35),label+" boot step "+step);
          assert(pose.knee.distanceTo(last.knee)<(plant ? .08 : .41),label+" knee jump");
          assert(pose.boot.angleTo(last.boot)<(plant ? .02 : Math.PI/2),label+" boot roll");
          if(plant)assert(maxStep(pose.skin,last.skin)<.09,label+" visible boot jump");
        }
        last=pose;
      }
      assert.equal(contact?.outcome,result);
      assert(contact.t>=impact+5,"exercise a late strike");
      assert(actor.ringwear.contact.sweep?.tree,"real fitted shell active");
      const retreat=frames.find(f=>f.tick===ready-1);
      const first=sample(retreat),repeat=sample(retreat),stance=sample(frames.at(-2));
      assert(first.ankle.distanceTo(repeat.ankle)<1e-6,"repeated ankle drift");
      assert(first.knee.distanceTo(repeat.knee)<1e-6,"repeated knee drift");
      assert(first.boot.angleTo(repeat.boot)<1e-6,"repeated sole drift");
      assert(maxStep(first.skin,repeat.skin)<1e-6,"repeated skin drift");
      assert(stance.ankle.distanceTo(repeat.ankle)<.06,"seek to stance");
      assert(stance.boot.angleTo(repeat.boot)<.02,"seek sole angle");
      assert(maxStep(stance.skin,repeat.skin)<.09,"seek visible boot jump");
      const again=sample(retreat);
      assert(again.ankle.distanceTo(first.ankle)<1e-6,"rewound ankle drift");
      assert(again.knee.distanceTo(first.knee)<1e-6,"rewound knee drift");
      assert(maxStep(again.skin,first.skin)<1e-6,"rewound skin drift");
    }finally{cast.forEach(actor=>actor.release());}
  });
}

// Seek without warming the previous contact pose. Compare against the
// same public sample with just its resolution withheld.
function direct(cast,ready,frame){
  poseCard(cast,ready);
  const before=JSON.stringify(frame);
  poseCard(cast,frame);
  assert.equal(JSON.stringify(frame),before);
  const actor=cast[0],foot=actor.contacts.find(c=>c.side===actor.kickingSide);
  const flat=actor.root.getWorldQuaternion(new Quaternion()).multiply(foot.footRest);
  const boot=foot.leg.tip.getWorldQuaternion(new Quaternion());
  return {ankle:point(foot.leg.tip),knee:point(foot.leg.lower),boot,tilt:flat.angleTo(boot)};
}
const resolution=e=>e.move===action && e.attacker===0 && e.outcome;
function unscored(frame){
  return {...frame,events:frame.events.filter(e=>!resolution(e))};
}
function samePose(a,b,label){
  assert(a.ankle.distanceTo(b.ankle)<1e-6,label+" ankle");
  assert(a.knee.distanceTo(b.knee)<1e-6,label+" knee");
  assert(a.boot.angleTo(b.boot)<1e-6,label+" sole");
}
test("a direct seek owns only a visible late score for this Freight instance",()=>{
  const ids=["chad","dale"],cast=ids.map(fittedActor);
  try{
    const {frames,impact}=record(0,false,1.84,2,ids);
    const late=frames.at(-3),ready=frames.at(-2);
    const wire=readFrame(createMatch(late.options),JSON.parse(JSON.stringify(packFrame(late,0))));
    const slow=sampleFrame(late,ready,late.tick+.5);
    assert.equal(late.events.find(resolution).t,impact+7);
    for(const frame of [late,wire,slow]){
      const pose=direct(cast,ready,frame),without=direct(cast,ready,unscored(frame));
      assert(pose.tilt<.12,"finish leveling the sole on a late seek");
      assert(without.tilt>.35,"missing evidence must preserve the authored sole");
      assert(pose.ankle.distanceTo(without.ankle)>.01,"the fitted ankle must move");
      samePose(direct(cast,ready,frame),pose,"rewind");
    }
    for(const [name,edit] of [
      ["wrong seat",e=>e.attacker=1],["wrong target",e=>e.defender=0],
      ["another attack",e=>e.move="front_kick"],
      ["another instance",(e,f)=>e.actionInstance=f.actionInstance+1],
      ["too early",e=>e.t=impact-1],["on time",e=>e.t=impact],
      ["expired",e=>e.t=impact+8],["future",e=>e.t=late.tick+1],
      ["fractional score",e=>e.t-=.5],["mismatched age",(_,f)=>f.age-=.5],
      ["miss",e=>e.outcome="short"],["evaded",e=>e.outcome="evade"],
    ]){
      const invalid=structuredClone(late);
      edit(invalid.events.find(resolution),invalid.players[0]);
      samePose(direct(cast,ready,invalid),direct(cast,ready,unscored(invalid)),name);
      assert(direct(cast,ready,invalid).tilt>.35,name+" changed the return");
    }
  }finally{cast.forEach(actor=>actor.release());}
});

test("earlier motion policies keep their Freight handoff after a late score",()=>{
  const ids=["chad","dale"],cast=ids.map(fittedActor);
  try{
    for(const kineticPolicy of [undefined,"recovery-v1","response-v2"]){
      const {frames,impact}=record(0,false,1.84,2,ids,{kineticPolicy});
      const late=frames.at(-3),ready=frames.at(-2);
      const scored=late.events.find(resolution);
      assert.equal(scored?.outcome,"hit");
      assert.equal(scored.t,impact+7);
      samePose(direct(cast,ready,late),direct(cast,ready,unscored(late)),kineticPolicy??"unmarked");
    }
  }finally{cast.forEach(actor=>actor.release());}
});

test("quarter-tick replay samples keep the returning boot above the mat",()=>{
  const ids=["chad","dale"],cast=ids.map(fittedActor);
  const {frames,ready}=record(0,false,1.84,2,ids);
  let surface,previous,floor=Infinity,count=0;
  try{
    for(const [i,frame] of frames.entries()){
      if(frame.tick>ready)break;
      const slow=frame.tick>=ready-7 && frame.tick<ready;
      for(const fraction of slow?[0,.25,.5,.75]:[0]){
        const sample=fraction ? sampleFrame(frame,frames[i+1],frame.tick+fraction) : frame;
        poseCard(cast,sample);
        if(frame.tick<ready-7)continue;
        const actor=cast[0];
        surface??=bootSurface(actor,actor.contacts.find(c=>c.side===actor.kickingSide).leg.tip);
        const skin=surface(),height=Math.min(...skin.map(p=>p.y))-actor.root.position.y;
        assert(height>=-.001 && height<floor+.003,"toe crossed or rebounded off the mat at "+sample.tick);
        if(previous)assert(maxStep(skin,previous)<(frame.tick===ready ? .015 : .12),"skin jumped at "+sample.tick);
        previous=skin;
        floor=height;
        count++;
      }
    }
    assert.equal(count,29);
    assert(Math.abs(floor)<.001);
  }finally{cast.forEach(actor=>actor.release());}
});

// On a full return the ankle already reaches its authored target. Turning
// the fitted sole must preserve that endpoint, even before a new command.
for(const [seat,guard,range,delay,result,ids] of [
  [0,false,1.52,99,"hit",["chad","dale"]],
  [1,false,1.52,99,"hit",["mondo","vex"]],
  [1,true,1.52,99,"block",["thomas","beer_bandit_bill"]],
  [0,true,1.52,99,"block",["wrecking_ball","chelsea"]],
  [0,false,1.68,99,"short",["chad","dale"]],
  [1,true,1.80,0,"miss",["chad","dale"]],
]){
  test(ids[0]+" ordinary Freight "+result+" levels the drawn sole, seat "+seat,async()=>{
    const {frames,impact,ready}=record(seat,guard,range,delay,ids);
    const event=frames.at(-1).events.find(e=>e.move===action&&e.attacker===seat&&e.outcome);
    const scored=result==="hit" || result==="block";
    assert.equal(event?.outcome,result);
    assert.equal(event.t,scored ? impact : impact+8);
    await preload(ids);
    const cast=frames[0].players.map(f=>fittedActor(f.id)),actor=cast[seat];
    let foot,surface,last;
    function sample(frame){
      poseCard(cast,frame);
      foot??=actor.contacts.find(c=>c.side===actor.kickingSide);
      if(frame.tick<ready-7 || frame.tick>ready)return;
      const {leg}=foot;
      const ankle=point(leg.tip),boot=leg.tip.getWorldQuaternion(new Quaternion());
      assert(ankle.distanceTo(leg.tipPosition)<1e-6,"sole adjustment moved the solved ankle");
      surface??=bootSurface(actor,leg.tip);
      const skin=surface();
      assert(skin.every(p=>p.y>=actor.root.position.y-.001),"boot crossed mat at "+frame.tick);
      if(!scored)assert(!actor.impactMark,"free swing borrowed a contact");
      return {ankle,boot,skin};
    }
    function plant(stance,prior){
      assert(stance.boot.angleTo(prior.boot)<.02,"sole snapped into stance");
      const travel=stance.ankle.distanceTo(prior.ankle);
      assert(maxStep(stance.skin,prior.skin)<travel+.015,"visible roll beyond ankle travel");
    }
    try{
      for(const frame of frames){
        const before=JSON.stringify(frame),pose=sample(frame);
        assert.equal(JSON.stringify(frame),before);
        if(frame.tick===ready)plant(pose,last);
        last=pose;
      }
      const first=sample(frames.at(-3)),again=sample(frames.at(-3));
      assert(maxStep(first.skin,again.skin)<1e-6,"held replay frame drifted");
      plant(sample(frames.at(-2)),again);
      const seek=sample(frames.at(-3));
      assert(maxStep(first.skin,seek.skin)<1e-6,"backward seek drifted");
    }finally{cast.forEach(actor=>actor.release());}
  });
}
