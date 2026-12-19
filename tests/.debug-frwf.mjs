// tests/roughhouse-contact.test.js
// Real Slam commands exercise the faster paired casts on the public fitted rigs.
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {Vector3} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {buildActor} from "../src/actors.js";
import {poseCard} from "../src/ensemble.js";
import {createMatch,step,currentRules} from "../src/simulation.js";
import {throwStage} from "../src/performance.js";
import {supportGrip} from "../src/grip-fit.js";
import {segmentGap} from "../src/joint-constraints.js";
import art from "../src/data/visuals.json" with {type:"json"};

const point=bone=>bone.getWorldPosition(new Vector3());
const sources=new Map();
async function rig(id) {
  if(!sources.has(id)) {
    const bytes=await readFile(new URL("../public"+art.fighters[id].model,import.meta.url));
    const data=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
    sources.set(id,(await new GLTFLoader().parseAsync(data,"")).scene);
  }
  return buildActor(id,sources.get(id));
}
const calls=[
  [{x:1,z:1},"falls_cutter"],
  [{z:-1},"eagle_suplex"],
  [{x:-1},"turntable_whirl"],
  [{x:-1,z:-1},"circuit_destroyer"],
  [{x:1},"tide_side_toss"],
  [{x:-1,z:1},"overpass_gutwrench"],
  [{z:1},"crater_spinebuster"],
  [{x:1,z:-1},"freight_press"],
];
function rigid(actor) {
  for(const c of actor.contacts)for(const chain of [c.arm,c.leg]) {
    const upper=point(chain.upper),lower=point(chain.lower),tip=point(chain.tip);
    assert.ok([...upper,...lower,...tip].every(Number.isFinite),"non-finite posed limb");
    assert.ok(Math.abs(upper.distanceTo(lower)-chain.first)<1e-6,"upper link stretched");
    assert.ok(Math.abs(lower.distanceTo(tip)-chain.second)<1e-6,"lower link stretched");
    const a=lower.clone().sub(upper).normalize(),b=tip.clone().sub(lower).normalize();
    const bend=Math.acos(Math.max(-1,Math.min(1,a.dot(b))));
    assert.ok(bend<=chain.limits.max+1e-6,"joint folded beyond its limit");
  }
}

test("normal direction and Slam inputs retain support and continuity through all eight faster casts",async()=>{
  const metrics={rules:currentRules,cases:0,supported:0,grip:0,crown:Infinity,releasedCrown:Infinity,boot:0,hipStep:0,landingStep:0};
  for(const ids of [["dale","chad"],["chelsea","atlas"],["atlas","chelsea"]]) {
    const actors=await Promise.all(ids.map(rig));
    try {
      for(const [direction,action] of calls) {
        const m=createMatch({rules:currentRules,ids,closeStart:true,seed:424});
        let prior;
        for(let t=0;t<150;t++) {
          step(m,{0:t===0?{...direction,act:"slam",pressId:1}:{},1:{}});
          poseCard(actors,m);
          actors.forEach(rigid);
          const [f,p]=m.players,[owner,receiver]=actors;
          const hip=point(receiver.bones.pelvis);
          if(prior && (p.mode==="thrown" || prior.mode==="thrown")) {
            const delta=hip.distanceTo(prior.hip);
            if(delta>metrics.hipStep){metrics.hipStep=delta;metrics.hipAt=[...ids,action,t,p.mode];}
            if(prior.mode==="thrown" && p.mode!=="thrown")metrics.landingStep=Math.max(metrics.landingStep,delta);
          }
          prior={hip,mode:p.mode};
          if(f.mode!=="throw")continue;
          assert.equal(f.action,action,"Slam selected a different cast");
          const u=throwStage(f);
          if(u>=.30)metrics.releasedCrown=Math.min(metrics.releasedCrown,
            segmentGap(point(owner.bones.head),hip,point(receiver.bones.chest)));
          if(u<.30 || u>.56)continue;
          for(let i=0;i<2;i++) {
            const target=new Vector3();
            if(!supportGrip(target,owner,receiver,f,i))continue;
            metrics.supported++;
            const error=point(owner.contacts[i].arm.tip).distanceTo(target);
            if(error>.175) console.log("DEBUG",ids.join(),action,t,i,u,error,owner.supportResidual,point(owner.contacts[i].arm.upper).distanceTo(target),owner.contacts[i].arm.first+owner.contacts[i].arm.second);if(error>metrics.grip){metrics.grip=error;metrics.gripAt=[...ids,action,t];}
            metrics.crown=Math.min(metrics.crown,segmentGap(point(owner.bones.head),hip,point(receiver.bones.chest)));
            metrics.boot=Math.max(metrics.boot,Math.abs(point(owner.contacts[i].leg.tip).y-owner.contacts[i].ankle.y));
          }
        }
        const hits=m.events.filter(e=>e.type==="throw");
        assert.equal(hits.length,1,"the single Slam press must complete one throw");
        assert.equal(hits[0].move,action);
        assert.ok(m.players[1].hp<100);
        metrics.cases++;
      }
    } finally {actors.forEach(a=>a.release());}
  }
  console.log("Roughhouse fitted support",metrics);
  assert.equal(metrics.cases,24);
  assert.ok(metrics.supported>60,"no load-bearing support samples");
  assert.ok(metrics.grip<.18,"missing load contact: "+JSON.stringify(metrics));
  assert.ok(metrics.crown>.32,"carrier crown inside the receiving trunk");
  assert.ok(metrics.releasedCrown>.32,"departing trunk crosses the carrier crown");
  assert.ok(metrics.boot<.012,"carrier support boots float");
  assert.ok(metrics.hipStep<.27,"release snaps the hips: "+JSON.stringify(metrics));
});
