// tests/running-intent.test.js
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {Vector3} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {createMatch,step} from "../src/simulation.js";
import {buildActor} from "../src/actors.js";
import {poseCard} from "../src/ensemble.js";
import {runningPunch} from "../src/combat-intent.js";
import {moves,moveAt} from "../src/league.js";
import art from "../src/data/visuals.json" with {type:"json"};

const pair=(range=1.4)=>{
  const m=createMatch({rules:21,mode:"training",drill:"timing"});
  Object.assign(m.players[0],{x:0,z:0,angle:0,vx:0,vz:5,speed:5,runTicks:25,stamina:100});
  Object.assign(m.players[1],{x:0,z:range,angle:Math.PI});
  return m;
};
test("running Punch chooses contact-compatible variety without another button",()=>{
  const m=pair(),[a,b]=m.players;
  assert.equal(runningPunch(a,b),"rebound");
  a.recentStrikes=["rebound"];
  assert.equal(runningPunch(a,b),"diving_forearm");
  b.z=1.1;
  assert.equal(runningPunch(a,b),"running_uppercut");
  a.stamina=8;
  assert.equal(runningPunch(a,b),"rebound");
  a.stamina=100;a.vz=-5;
  assert.equal(runningPunch(a,b),"rebound");
  for(const id of ["running_uppercut","diving_forearm"]) {
    const bout=pair(id==="running_uppercut"?1.1:1.55),f=bout.players[0];
    f.recentStrikes=["rebound"];
    step(bout,[{act:"punch",run:true,z:1},{}]);
    assert.equal(f.action,id);
    assert.equal(f.inputFeedback.move,id);
    for(let t=0;t<90;t++)step(bout,[{},{}]);
    assert.ok(bout.events.some(e=>e.move===id && e.outcome==="hit"),id);
    assert.equal(f.mode,"ready");
  }
});

test("leaping punches leave the floor, meet the target, and replant",async()=>{
  const actors=[];
  for(const id of ["chad","dale"]) {
    const bytes=await readFile(new URL("../public"+art.fighters[id].model,import.meta.url));
    const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),"");
    actors.push(buildActor(id,scene));
  }
  const evidence=[];
  for(const id of ["running_uppercut","diving_forearm"]) {
    const m=pair(id==="running_uppercut"?1.1:1.55),[f,p]=m.players;
    f.recentStrikes=["rebound"];
    poseCard(actors,m);
    step(m,[{act:"punch",run:true,z:1},{}]);
    assert.equal(f.action,id);
    let airborne=0,gap=null;
    for(let t=0;t<90;t++) {
      poseCard(actors,m);
      const a=actors[0],wind=Math.ceil(moveAt(id,21).anticipationDuration*60);
      const heights=a.contacts.map(c=>c.leg.tip.getWorldPosition(new Vector3()).y-c.ankle.y);
      if(f.mode==="attack" && f.age===wind && f.hit) {
        const hand=a.contacts[a.strikeSide<0?0:1].arm.tip.getWorldPosition(new Vector3());
        const target=actors[1].bones[id.endsWith("uppercut")?"head":"chest"].getWorldPosition(new Vector3());
        gap=hand.distanceTo(target);
      }
      if(f.mode==="attack")airborne=Math.max(airborne,Math.min(...heights));
      if(f.mode==="ready" && t>60)assert.ok(Math.max(...heights.map(Math.abs))<.012,id+" landing");
      step(m,[{},{}]);
    }
    evidence.push({id,airborne,gap});
    assert.ok(airborne>.12,id+" takeoff "+airborne);
    assert.ok(gap!==null && gap>.07 && gap<.30,id+" contact "+gap);
  }
  console.log("Leaping fist contact",evidence);
  actors.forEach(a=>a.release());
});
