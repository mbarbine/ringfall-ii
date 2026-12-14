// tests/breakfall-contact.test.js
// Sample actual Slam and release-response commands on the public fitted rigs.
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {Vector3} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {buildActor} from "../src/actors.js";
import {poseCard} from "../src/ensemble.js";
import {createMatch,step,currentRules} from "../src/simulation.js";
import art from "../src/data/visuals.json" with {type:"json"};

const point=bone=>bone.getWorldPosition(new Vector3());
const sources=new Map();
async function rig(id) {
  if(!sources.has(id)) {
    const b=await readFile(new URL("../public"+art.fighters[id].model,import.meta.url));
    sources.set(id,(await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),"")).scene);
  }
  return buildActor(id,sources.get(id));
}
function rigid(actor) {
  for(const c of actor.contacts)for(const chain of [c.arm,c.leg]) {
    const a=point(chain.upper),b=point(chain.lower),p=point(chain.tip);
    assert.ok([...a,...b,...p].every(Number.isFinite),"non-finite limb");
    assert.ok(Math.abs(a.distanceTo(b)-chain.first)<1e-6,"upper link stretched");
    assert.ok(Math.abs(b.distanceTo(p)-chain.second)<1e-6,"lower link stretched");
    const bend=Math.acos(Math.max(-1,Math.min(1,b.clone().sub(a).normalize().dot(p.sub(b).normalize()))));
    assert.ok(bend<=chain.limits.max+1e-6,"joint exceeds its anatomical limit");
  }
}
const calls=[
  [{z:-1},"eagle_suplex"],
  [{x:1},"tide_side_toss"],
  [{x:1,z:-1},"freight_press"],
  [{x:-1,z:-1},"circuit_destroyer"],
];

test("normal release choices preserve scored landings and matching turn-outs on fitted bodies",async()=>{
  const metrics={rules:currentRules,cases:0,escapes:0,hits:0,hipStep:0,boundaryStep:0,escapeBoot:0,escapeStance:0,shinFloor:Infinity,soleFloor:Infinity};
  for(const ids of [["chelsea","atlas"],["atlas","chelsea"]]) {
    const actors=await Promise.all(ids.map(rig));
    try {
      for(const [direction,action] of calls)for(const lane of ["sling","drive"])for(const match of [false,true]) {
        const m=createMatch({rules:currentRules,ids,closeStart:true,seed:424});
        let chosen=false,answered=false,prior,lastThrow;
        for(let t=0;t<170;t++) {
          const [f,p]=m.players,input={0:{},1:{}};
          if(t===0)input[0]={...direction,act:"slam",pressId:1};
          if(f.mode==="throw" && f.age>=3 && !chosen) {
            input[0]={act:lane==="sling"?"punch":"kick",pressId:2};chosen=true;
          }
          if(f.releaseMove?.lane && f.age>=f.releaseMove.at+3 && !answered) {
            const answer=match?lane:lane==="sling"?"drive":"sling";
            input[1]={act:answer==="sling"?"punch":"kick",pressId:3};answered=true;
          }
          step(m,input);poseCard(actors,m);actors.forEach(rigid);
          const hip=point(actors[1].bones.pelvis);
          if(p.mode==="thrown")for(const c of actors[1].contacts) {
            const shin=point(c.leg.lower).y,sole=point(c.leg.tip).y-c.ankle.y;
            if(shin<metrics.shinFloor){metrics.shinFloor=shin;metrics.shinAt=[...ids,action,lane,match,m.tick,p.age];}
            if(sole<metrics.soleFloor){metrics.soleFloor=sole;metrics.soleAt=[...ids,action,lane,match,m.tick,p.age];}
          }
          if(prior && (p.mode==="thrown" || prior.mode==="thrown")) {
            const delta=hip.distanceTo(prior.hip);
            if(delta>metrics.hipStep) {metrics.hipStep=delta;metrics.hipAt=[...ids,action,lane,match,m.tick,p.mode];}
            if(prior.mode==="thrown" && p.mode!=="thrown") {
              metrics.boundaryStep=Math.max(metrics.boundaryStep,delta);
              if(match) {
                assert.equal(p.mode,"stun");
                assert.equal(p.falls,0,"a matched turn-out is not a knockdown");
                assert.ok(lastThrow?.escape,"no rendered escape trajectory");
                metrics.escapeBoot=Math.max(metrics.escapeBoot,lastThrow.boot);
                metrics.escapeStance=Math.max(metrics.escapeStance,lastThrow.stance);
              }
            }
          }
          if(p.mode==="thrown") {
            const receiver=actors[1],inverse=receiver.root.quaternion.clone().invert();
            lastThrow={escape:!!p.releaseMove?.escape,
              boot:Math.max(...receiver.contacts.map(c=>Math.abs(point(c.leg.tip).y-c.ankle.y))),
              stance:Math.max(...receiver.contacts.map(c=>{
                const offset=point(c.leg.tip).sub(hip).applyQuaternion(inverse);
                return Math.hypot(offset.x-c.side*.19,offset.z-(c.side===receiver.motion.lead?.16:-.14));
              }))};
          }
          prior={hip,mode:p.mode};
        }
        assert.ok(chosen && answered,"normal branch inputs were never available");
        const release=m.events.filter(e=>e.type==="release");
        assert.equal(release.length,1);assert.equal(release[0].branch,lane);
        const hits=m.events.filter(e=>e.type==="throw" && e.move===action);
        if(match) {
          assert.equal(hits.length,0,"matched response still scored a throw");
          assert.equal(m.players[1].hp,100,"escape took landing damage");
          assert.equal(m.events.filter(e=>e.breakfall).length,1);
          metrics.escapes++;
        } else {
          assert.equal(hits.length,1);assert.equal(hits[0].branch,lane);
          assert.ok(m.players[1].hp<100);metrics.hits++;
        }
        metrics.cases++;
      }
    } finally {actors.forEach(a=>a.release());}
  }
  console.log("Breakfall fitted paths",metrics);
  assert.equal(metrics.cases,32);assert.equal(metrics.escapes,16);assert.equal(metrics.hits,16);
  assert.ok(metrics.hipStep<.27,"release path exceeds the existing 270 mm bound: "+JSON.stringify(metrics));
  assert.ok(metrics.escapeBoot<.012,"turn-out does not establish both supporting boots: "+JSON.stringify(metrics));
  assert.ok(metrics.escapeStance<.012,"turn-out does not place both boots under the shared pelvis: "+JSON.stringify(metrics));
  assert.ok(metrics.shinFloor>=.09,"released knee crosses the floor: "+JSON.stringify(metrics));
  assert.ok(metrics.soleFloor>=-.001,"released sole crosses the floor: "+JSON.stringify(metrics));
});
