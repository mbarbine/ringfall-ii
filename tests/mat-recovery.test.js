// tests/mat-recovery.test.js
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {Vector3} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {buildActor} from "../src/actors.js";
import {Highlight} from "../src/broadcast.js";
import art from "../src/data/visuals.json" with {type:"json"};
import {poseCard} from "../src/ensemble.js";
import {createMatch,step} from "../src/simulation.js";

async function rig(id) {
  const bytes=await readFile(new URL("../public"+art.fighters[id].model,import.meta.url));
  const data=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
  return buildActor(id,(await new GLTFLoader().parseAsync(data,"")).scene);
}

const position=bone=>bone.getWorldPosition(new Vector3());
function markers(actor) {
  const joints={head:position(actor.bones.head)};
  for(const side of ["left","right"])for(const name of ["Hand","Forearm","Shin","Foot"]) {
    joints[side+name]=position(actor.bones[side+name]);
  }
  return joints;
}

for(const manual of [false,true])test((manual?"Manual":"Automatic")+" recovery posts the hand without a wrist or elbow snap",async()=>{
  for(const id of ["chad","atlas","chelsea"]) {
    const ids=["dale",id],film=new Highlight();
    const m=createMatch({ids,closeStart:true,format:"brawl",seed:739}),f=m.players[1];
    step(m,[{act:"slam",pressId:1},{}]);
    while(m.tick<220 && f.mode!=="down")step(m,[{},{}]);
    assert.equal(f.mode,"down");
    while(f.mode==="down" && m.tick<380) {
      step(m,[{},manual && f.age===47?{act:"action",z:1}:f.age>=32?{z:1}:{}]);
      film.record(m);
    }
    assert.equal(f.mode,"ready");
    const actors=await Promise.all(ids.map(rig)),actor=actors[1];
    try {
      actor.lightRig=id==="chelsea";
      let last,plant=false,stroke=false,released=false;
      const samples=[];
      for(const frame of film.history) {
        const player=frame.players[1];
        if(player.mode!=="down")continue;
        poseCard(actors,frame);
        const {rise,crawl}=actor.mat,now=markers(actor);
        const post=actor.contacts.find(c=>c.side!==actor.motion.lead);
        if(crawl===1)stroke=true;
        if(manual && player.age===48) {
          assert.ok(player.wake?.plant?.weight);
          assert.equal(player.crawl,undefined);
        }
        if(rise>.21 && rise<.36 && position(post.arm.tip).y-actor.root.position.y<.1)plant=true;
        if(rise>0 && !player.crawl)released=true;
        if(last && (rise>0 || player.wake?.plant)) {
          for(const joint of ["leftHand","rightHand","leftForearm","rightForearm"]) {
            const distance=now[joint].distanceTo(last[joint]);
            assert.ok(distance<.18,`${id} tick ${frame.tick} ${joint} moved ${distance} m`);
          }
          for(const c of actor.contacts) {
            assert.ok(position(c.leg.tip).y>=actor.root.position.y+c.ankle.y-1e-5);
            assert.ok(position(c.leg.lower).y>=actor.root.position.y+.09);
          }
        }
        if(player.age%13===0 || player.wake?.start===player.age)samples.push({frame,now});
        last=now;
      }
      assert.ok(stroke && plant && released,id+" must complete the handoff");
      for(const {frame,now} of samples.reverse()) {
        poseCard(actors,frame);
        const replay=markers(actor);
        for(const joint in now)assert.ok(replay[joint].distanceTo(now[joint])<1e-6,id+" seek "+frame.tick);
      }
    } finally {actors.forEach(a=>a.release());}
  }
});
