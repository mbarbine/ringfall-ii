// tests/guard-ownership.test.js
// A real blocked strike must release arm ownership back to the close guard.
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {Vector3} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {buildActor} from "../src/actors.js";
import {poseCard} from "../src/ensemble.js";
import {palmCenter} from "../src/contact-patches.js";
import {createMatch,step} from "../src/simulation.js";
import art from "../src/data/visuals.json" with {type:"json"};

const sources=new Map();
const point=bone=>bone.getWorldPosition(new Vector3());
async function rig(id) {
  if(!sources.has(id)) {
    const data=await readFile(new URL("../public"+art.fighters[id].model,import.meta.url));
    const {scene}=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),"");
    sources.set(id,scene);
  }
  return buildActor(id,sources.get(id));
}

test("a normal block returns both hands to a clear close guard in either seat",async()=>{
  for(const attacking of [0,1]) {
    const actors=await Promise.all(["chad","dale"].map(rig));
    try {
      const m=createMatch({ids:["chad","dale"],rules:39,venue:"dome",seed:424});
      for(const [seat,f] of m.players.entries())Object.assign(f,{x:0,z:(seat-.5)*1.1,angle:seat*Math.PI});
      let blockedAt=null,samples=0,minimum=Infinity;
      for(let tick=0;tick<150;tick++) {
        const distance=Math.abs(m.players[0].z-m.players[1].z);
        const approaching=tick>65 && distance>.81;
        const commands=m.players.map((f,seat)=>({
          guard:seat!==attacking || tick>45,
          z:approaching?(seat===0?1:-1):0,
          ...(tick===10 && seat===attacking?{act:"punch"}:{}),
        }));
        step(m,commands);poseCard(actors,m);
        const event=m.events.find(e=>e.type==="block");
        if(event && blockedAt==null)blockedAt=event.t;
        if(tick<110)continue;
        assert.ok(blockedAt!=null,"the normal strike never reached the guard");
        const receiver=m.players[1-attacking];
        assert.ok(receiver.guardContact && !receiver.guardContact.parry,
          "fixture must retain an expired ordinary block, not inject one");
        assert.ok(m.tick-receiver.guardContact.t>17);
        assert.ok(m.players.every(f=>f.mode==="ready" && f.guard));
        assert.ok(distance<1.04,"normal approach never reached the close-guard fit");
        const palms=actors.map(a=>a.contacts.map(c=>palmCenter(c.arm,new Vector3())));
        for(const a of palms[0])for(const b of palms[1])minimum=Math.min(minimum,a.distanceTo(b));
        for(const a of actors)for(const c of a.contacts) {
          const palm=palmCenter(c.arm,new Vector3());
          for(const head of actors.map(actor=>point(actor.bones.head)))
            assert.ok(palm.distanceTo(head)>.10,"close guard crosses a head landmark");
          const upper=point(c.arm.upper),elbow=point(c.arm.lower),wrist=point(c.arm.tip);
          assert.ok(Math.abs(upper.distanceTo(elbow)-c.arm.first)<1e-6);
          assert.ok(Math.abs(elbow.distanceTo(wrist)-c.arm.second)<1e-6);
          const angle=Math.acos(Math.max(-1,Math.min(1,elbow.clone().sub(upper).normalize()
            .dot(wrist.clone().sub(elbow).normalize()))));
          assert.ok(angle<=c.arm.limits.max+1e-6,"guard separation violated the joint limit");
        }
        samples++;
      }
      assert.equal(samples,40);
      assert.ok(minimum>.10,"opposing palms overlap after the block: "+minimum);
    } finally {actors.forEach(a=>a.release());}
  }
});
