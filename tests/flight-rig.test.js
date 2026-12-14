// tests/flight-rig.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {Vector3} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {buildActor} from "../src/actors.js";
import {poseCard} from "../src/ensemble.js";
import {createMatch,step} from "../src/simulation.js";
import {profiles,flightPlan} from "../src/breakaway.js";
import {contactZone} from "../src/impact.js";
import art from "../src/data/visuals.json" with {type:"json"};

async function rig(id) {
  const bytes=await readFile(new URL("../public"+art.fighters[id].model,import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),"");
  return buildActor(id,scene);
}
const pos=b=>b.getWorldPosition(new Vector3());
test("flight contacts reach fitted joints with rigid limbs across weight classes",async()=>{
  const worst={};
  for(const ids of [["chad","dale"],["vex","atlas"],["atlas","chelsea"],["nova","holly_claw"]]){
    const actors=await Promise.all(ids.map(rig));
    try {
      for(const [id,s] of Object.entries(profiles))for(const side of [-1,1]){
        const m=createMatch({ids}),[a,b]=m.players;
        a.x=-.59;b.x=.59;
        const flight=flightPlan(a,b,{z:-side},id);
        Object.assign(a,{mode:"attack",angle:Math.PI/2,age:0,duration:s.end,action:id,target:1,
          strikeKey:s.kick?"K":"P",chain:1,kicks:1,flight});
        for(let t=0;t<s.wind;t++){
          step(m,[{},{}]);
          poseCard(actors,m);
        }
        assert.equal(a.hits,1,id);
        const limb=actors[0].contacts[side<0?0:1],chain=s.kick?limb.leg:limb.arm;
        const target=actors[1].bones[{head:"head",body:"chest",leg:"leftShin"}[contactZone(id)]];
        const gap=pos(id==="comet_high_elbow"?chain.lower:chain.tip).distanceTo(pos(target));
        worst[id]=Math.max(worst[id]??0,gap);
        assert.ok(pos(chain.upper).distanceTo(pos(chain.tip))<=chain.first+chain.second+.001,id);
      }
    } finally {actors.forEach(a=>a.release());}
  }
  console.log("Wrist, elbow or ankle to target joint, max mm",Object.fromEntries(Object.entries(worst).map(([k,d])=>[k,Math.round(d*1000)])));
  for(const [id,d] of Object.entries(worst))assert.ok(d<=.185,id+" missed target joint by "+d);
});
