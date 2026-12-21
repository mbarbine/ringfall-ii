// tests/flight-rig.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {Vector3} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {buildActor} from "../src/actors.js";
import {poseCard} from "../src/ensemble.js";
import {makeReel} from "../src/film-room.js";
import {createMatch,step} from "../src/simulation.js";
import {profiles,flightPlan} from "../src/breakaway.js";
import {bodyFlight} from "../src/flight-pose.js";
import {contactZone} from "../src/impact.js";
import art from "../src/data/visuals.json" with {type:"json"};

async function rig(id,creation) {
  const bytes=await readFile(new URL("../public"+art.fighters[id].model,import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),"");
  return buildActor(id,scene,{creation});
}
const pos=b=>b.getWorldPosition(new Vector3());
test("Switchback leads with the boot at contact in real time and on a direct seek",async()=>{
  const {film,game}=makeReel("surge");
  const tick=film.best.event.t;
  for(const start of [0,tick]){
    const actors=await Promise.all(game.options.ids.map((id,i)=>rig(id,game.options.designs[i])));
    try{
      for(let t=start;t<=tick;t++)poseCard(actors,film.at(t));
      const [a,b]=actors, f=film.at(tick).players[0];
      assert.equal(f.action,"switchback_kick");
      const leg=a.contacts[a.kickingSide<0?0:1].leg;
      const ankle=pos(leg.tip), span=leg.first+leg.second;
      const reach=ankle.distanceTo(pos(leg.upper))/span;
      assert.ok(reach>.94 && reach<=1.001,"lead leg extension "+reach);
      assert.ok(ankle.distanceTo(pos(b.bones.chest))<.17);
      const forward=new Vector3(Math.sin(f.angle),0,Math.cos(f.angle));
      assert.ok(ankle.sub(pos(leg.lower)).dot(forward)>.31);
    }finally{actors.forEach(a=>a.release());}
  }
});
test("flight contacts reach fitted joints with rigid limbs across weight classes",async()=>{
  const worst={};
  for(const ids of [["chad","dale"],["vex","atlas"],["atlas","chelsea"],["nova","holly_claw"]]){
    const actors=await Promise.all(ids.map(id=>rig(id)));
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
        const contact=bodyFlight(id)?actors[0].bones.chest:id==="comet_high_elbow"?chain.lower:chain.tip;
        const gap=pos(contact).distanceTo(pos(target));
        if(bodyFlight(id))assert.ok(gap>=.210 && gap<.395,`${id} torso gap ${gap} for ${ids} side ${side}`);
        worst[id]=Math.max(worst[id]??0,gap);
        const upper=pos(chain.upper),middle=pos(chain.lower),tip=pos(chain.tip);
        assert.ok(upper.distanceTo(tip)<=chain.first+chain.second+.001,id);
        assert.ok(Math.abs(upper.distanceTo(middle)-chain.first)<1e-6,id+" upper link stretched");
        assert.ok(Math.abs(middle.distanceTo(tip)-chain.second)<1e-6,id+" distal link stretched");
        if(chain.limits){
          const bend=middle.clone().sub(upper).angleTo(tip.clone().sub(middle));
          assert.ok(bend>=chain.limits.min-1e-6 && bend<=chain.limits.max+1e-6,id+" joint flex "+bend);
        }
      }
    } finally {actors.forEach(a=>a.release());}
  }
  console.log("Chest, wrist, elbow or ankle to target joint, max mm",Object.fromEntries(Object.entries(worst).map(([k,d])=>[k,Math.round(d*1000)])));
  for(const [id,d] of Object.entries(worst))if(!bodyFlight(id))assert.ok(d<=.185,id+" missed target joint by "+d);
});
