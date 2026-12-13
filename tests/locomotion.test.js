// tests/locomotion.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { roster } from "../src/league.js";
import { gaitProfile,advanceGait,sampleGait } from "../src/locomotion.js";
import { createMatch,step } from "../src/simulation.js";
import { buildActor,pose } from "../src/actors.js";
import { packFrame,readFrame,sampleFrame } from "../src/broadcast.js";
import art from "../src/data/visuals.json" with {type:"json"};

test("roster gait cadence scales with speed without a phase jump",()=>{
  for(const {id} of roster) {
    for(const speed of [2.4,5.8]) {
      const gait=gaitProfile(id,speed),cycles=speed/gait.strideLength;
      assert.ok(cycles>1 && cycles<3,id+" cycle frequency "+cycles);
      assert.ok(speed<3?gait.duty>.5:gait.duty<.5);
    }
    const m=createMatch({ids:[id,"chad"],rules:21});
    const f=m.players[0];
    let before=0;
    for(let tick=0;tick<180;tick++) {
      f.speed=tick<60?2.4:tick<120?5.8:0;
      f.distance+=f.speed/60;
      advanceGait(m);
      const change=(f.gaitPhase-before+1)%1;
      assert.ok(change<.055,id+" discontinuous phase "+change);
      if(!f.speed)assert.equal(f.gaitPhase,before);
      before=f.gaitPhase;
    }
  }
  assert.ok(Math.abs(sampleGait(.98,.02,.5))<1e-9);
});

test("room interpolation starts a pressed move on its authoritative tick",()=>{
  const m=createMatch({rules:21});
  step(m,{0:{},1:{}});
  const a=structuredClone(m);
  step(m,{0:{act:"punch"},1:{}});
  const started=m.tick;
  step(m,{0:{},1:{}});
  const b=readFrame(a,packFrame(m));
  const before=sampleFrame(a,b,started-.1),after=sampleFrame(a,b,started);
  assert.equal(before.players[0].mode,"ready");
  assert.equal(after.players[0].mode,"attack");
  assert.equal(after.players[0].inputFeedback.status,"started");
  assert.equal(after.players[0].age,0);
  assert.ok(Number.isFinite(after.players[0].gaitPhase));
});

test("long strides plant supporting boots and settle after a sprint",async()=>{
  const report=[];
  for(const id of ["chad","sonny","atlas"]) {
    const bytes=await readFile(new URL("../public"+art.fighters[id].model,import.meta.url));
    const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),"");
    const actor=buildActor(id,scene);actor.rules=21;
    const m=createMatch({ids:[id,"dale"],rules:21}),f=m.players[0];
    Object.assign(f,{x:0,z:0,angle:0,distance:0});
    let marks=[null,null],last=[0,0],maxHeight=0,maxSlide=0;
    for(let tick=0;tick<300;tick++) {
      f.speed=tick<120?2.4:tick<240?5.8:0;
      f.z+=f.speed/60;f.distance+=f.speed/60;
      advanceGait(m);pose(actor,f,tick);
      for(const [i,foot] of actor.contacts.entries()) {
        const ankle=foot.leg.tip.getWorldPosition(new Vector3());
        const planted=tick>35 && f.speed && foot.phase<actor.motion.duty;
        if(!planted || foot.phase<last[i])marks[i]=null;
        if(planted) {
          marks[i]??=ankle.clone();
          maxHeight=Math.max(maxHeight,Math.abs(ankle.y-foot.ankle.y));
          maxSlide=Math.max(maxSlide,ankle.distanceTo(marks[i]));
        }
        last[i]=foot.phase;
      }
    }
    for(const foot of actor.contacts)assert.ok(Math.abs(foot.leg.tip.getWorldPosition(new Vector3()).y-foot.ankle.y)<.005,id+" stopped foot");
    report.push({id,maxHeight,maxSlide});
    actor.release();
  }
  console.log("Rules 21 support feet",report);
  for(const row of report) {
    assert.ok(row.maxHeight<.002,row.id+" support height "+row.maxHeight);
    assert.ok(row.maxSlide<.002,row.id+" support slide "+row.maxSlide);
  }
});
