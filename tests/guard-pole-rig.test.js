import assert from "node:assert/strict";
import test from "node:test";
import {Quaternion,Vector3} from "three";
import {createMatch,currentRules,step} from "../src/simulation.js";
import {meshPolicy} from "../src/support-map.js";
import {equipmentPolicy} from "../src/held-combat.js";
import {kineticPolicy} from "../src/kinetic-recovery.js";
import {poseCard} from "../src/ensemble.js";
import {palmCenter} from "../src/contact-patches.js";
import {segmentGap} from "../src/joint-constraints.js";
import {fittedActor,preload} from "../tools/grip-continuity.mjs";

import {route,resolution} from "../tools/ringside-routes.mjs";

const point=bone=>bone.getWorldPosition(new Vector3());
function match(ids,seed){
  return createMatch({ids,seed,rules:currentRules,mode:"singles",venue:"dome",
    difficulty:"normal",closeStart:true,traversal:meshPolicy,equipmentPolicy,kineticPolicy});
}

function pose(actors,frame){
  const before=JSON.stringify(frame);
  poseCard(actors,frame,true,false);
  assert.equal(JSON.stringify(frame),before,"presentation changed the recorded match");
}

function landmarks(actors,seat){
  return actors[seat].contacts.map(({arm,side})=>({
    side,upper:point(arm.upper),elbow:point(arm.lower),wrist:point(arm.tip),
    rotation:arm.upper.getWorldQuaternion(new Quaternion()),palm:palmCenter(arm,new Vector3())
  }));
}

function checkArms(actors,seat,previous,frame,ready){
  const actor=actors[seat],current=landmarks(actors,seat);
  const hip=point(actor.bones.pelvis),chest=point(actor.bones.chest);
  const radius=Math.min(.207,.146+Math.max(0,actor.mass-80)*.00045);
  for(const [i,hand] of current.entries()){
    const {arm}=actor.contacts[i],{upper,elbow,wrist,palm}=hand;
    const label=frame.players[seat].id+" side "+hand.side+" tick "+frame.tick;
    assert(Math.abs(upper.distanceTo(elbow)-arm.first)<1e-6,label+" upper arm length");
    assert(Math.abs(elbow.distanceTo(wrist)-arm.second)<1e-6,label+" forearm length");
    const flex=elbow.clone().sub(upper).angleTo(wrist.clone().sub(elbow));
    assert(flex>=arm.limits.min-1e-6&&flex<=arm.limits.max+1e-6,label+" joint limits");
    assert(segmentGap(elbow,hip,chest)>=radius+.046-.0005,label+" elbow through ribs");
    for(const u of [.28,.58,.82]){
      const sample=elbow.clone().lerp(wrist,u);
      assert(segmentGap(sample,hip,chest)>=radius+.038-.0005,label+" forearm through ribs");
    }
    if(ready){
      for(const other of actors)assert(palm.distanceTo(point(other.bones.head))>.10,label+" head clearance");
      for(const {arm:other} of actors[1-seat].contacts){
        assert(palm.distanceTo(palmCenter(other,new Vector3()))>.10,label+" palm clearance");
      }
    }
    if(!previous)continue;
    for(const key of ["elbow","wrist","palm"]){
      const travel=hand[key].distanceTo(previous[i][key]);
      assert(travel<.18,label+" "+key+" moved "+Math.round(1000*travel)+" mm");
    }
    assert(hand.rotation.angleTo(previous[i].rotation)<Math.PI/3,label+" upper arm swivel");
  }
  return current;
}

test("the fitted kick and return to guard keep both elbows on continuous paths",async()=>{
  const ids=["chad","dale"],m=match(ids,418001);
  await preload(ids);
  const actors=ids.map(fittedActor);
  let previous,kicks=0,recoveries=0,changes=0,guard=false;
  try{
    // The ordinary CPU reply to this input tape loads a Freight Front Kick.
    // Pose every native tick, including the approach and every guard edge.
    for(let i=0;i<84;i++){
      const input=i===0?{act:"kick",pressId:1}:i===28?{act:"punch",pressId:2}:
        i===60?{act:"grapple",pressId:3}:i<22?{x:.7,z:.13}:i<41?{guard:true}:
        i<60?{x:.85}:i<78?{z:-.35}:{x:-1};
      step(m,{0:input});
      pose(actors,m);
      const f=m.players[1];
      if(f.action==="freight_front_kick"){
        kicks++;
        previous=checkArms(actors,1,previous,m,false);
      }else if(kicks&&f.mode==="ready"){
        recoveries++;
        if(f.guard!==guard)changes++;
        guard=f.guard;
        previous=checkArms(actors,1,previous,m,true);
      }else previous=landmarks(actors,1);
    }
    assert(kicks>=30&&recoveries>=20&&changes>=3,"the full kick and guard changes must be exercised");
    assert(actors[1].ringwear.contact.sweep?.tree,"the fitted shell must be active");
  }finally{actors.forEach(actor=>actor.release());}
});

for(const [ids,angle] of [[["chad","dale"],0],[["dale","chad"],1.28]]){
  test("close guard switches and backward seeks on both sides "+ids.join("/"),async()=>{
    const m=match(ids,424);
    await preload(ids);
    const actors=ids.map(fittedActor),previous=[],saved=[];
    for(const [seat,p] of m.players.entries()){
      const offset=.74*(seat-.5);
      Object.assign(p,{x:Math.sin(angle)*offset,z:Math.cos(angle)*offset,angle:angle+Math.PI*seat});
    }
    try{
      for(let i=0;i<36;i++){
        step(m,[{guard:i<11||i>=17&&i<28},{guard:i>=5&&i<14||i>=21&&i<32}]);
        pose(actors,m);
        for(const seat of [0,1]){
          assert.equal(m.players[seat].mode,"ready");
          previous[seat]=checkArms(actors,seat,previous[seat],m,true);
        }
        if([6,15,22,33].includes(m.tick))saved.push(structuredClone(m));
      }
      for(const frame of saved.reverse()){
        const seek=()=>{
          pose(actors,m);
          pose(actors,frame);
          return [0,1].flatMap(seat=>checkArms(actors,seat,null,frame,true));
        };
        const first=seek(),again=seek();
        for(const [i,a] of first.entries())for(const key of ["wrist","elbow"]){
          assert(a[key].distanceTo(again[i][key])<1e-8,"backward seek accumulated "+key+" drift");
        }
      }
    }finally{actors.forEach(actor=>actor.release());}
  });
}

for(const [kind,verb] of [["case","overhead"],["railPanel","sweep"],["monitor","overhead"]]){
  for(const seat of [0,1]){
    test("return to cover after "+kind+" "+verb+" in seat "+seat,async()=>{
      const frames=[];
      const run=route(kind,verb,seat,{observe:m=>frames.push(structuredClone(m))});
      const events=resolution(run);
      assert.equal(events.length,1);
      assert.equal(events[0].type,"gear-hit");
      const ids=frames[0].players.map(f=>f.id);
      await preload(ids);
      const actors=ids.map(fittedActor),defender=1-seat;
      let previous,recovered,checked=0,stunned=false;
      try{
        for(const frame of frames){
          pose(actors,frame);
          const f=frame.players[defender];
          if(frame.tick<=events[0].t)continue;
          if(f.mode==="stun")stunned=true;
          if(!stunned||f.mode!=="ready")continue;
          if(checked===3)recovered=frame;
          previous=checkArms(actors,defender,previous,frame,true);
          if(++checked===15)break;
        }
        assert.equal(checked,15,"missing fitted recovery");
        const seek=()=>{
          pose(actors,frames.at(-1));
          pose(actors,recovered);
          return landmarks(actors,defender);
        };
        const first=seek(),second=seek();
        for(const [i,hand] of first.entries())for(const key of ["elbow","wrist","palm"])
          assert(hand[key].distanceTo(second[i][key])<1e-8,key+" changed across backward seeks");
      }finally{actors.forEach(a=>a.release());}
    });
  }
}
