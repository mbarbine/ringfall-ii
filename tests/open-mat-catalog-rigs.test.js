import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {Vector3} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {createMatch,stepMountPractice} from "../src/simulation.js";
import {buildActor} from "../src/actors.js";
import {poseCard} from "../src/ensemble.js";
import art from "../src/data/visuals.json" with {type:"json"};

const hashes={atlas:"8b4604d95b9d213d19cdd5a8339fcf7d141ff03a",nova:"61db2d5dedb45bd37f745a0c07329874cad50f1e"};
const scene=new Map();
for(const [id,sha] of Object.entries(hashes)){
  const bytes=await readFile(new URL("../public"+art.fighters[id].model,import.meta.url));
  const digest=createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
  assert.equal(digest,sha,id+" fixture differs from the pinned catalog asset; review before rebasing");
  const {scene: gltf}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),"");
  scene.set(id,gltf);
}

function run(ids,guarded){
  const m=createMatch({rules:39,ids,mode:"training",drill:"mat",closeStart:true});
  const [top,bottom]=m.players;
  const pair=ids.map(id=>buildActor(id,scene.get(id)));
  const min={heads:Infinity,boots:Infinity,riderKnees:Infinity};
  const observed=new Set();
  let samples=0;
  const hit=()=>m.events.findLast(e=>e.mat&&/^mat_(?:left|right)$/.test(e.move??"")&&e.outcome);
  const track=(on={})=>{
    stepMountPractice(m,{0:on,1:guarded?{guard:true}:{}});
    const state=JSON.stringify(m);
    poseCard(pair,m,false);
    assert.equal(JSON.stringify(m),state,"pose must not mutate authority state");
    if(!top.matPlay?.freestyle) return;
    observed.add(top.matPlay.freeHold?"hold":top.matPlay.freeStrike?"strike":"mounted");
    const heads=pair.map(a=>a.bones.head.getWorldPosition(new Vector3()));
    min.heads=Math.min(min.heads,heads[0].distanceTo(heads[1]));
    for(const a of pair)for(const c of a.contacts){
      assert.ok(c.leg?.tip && c.arm?.tip,"catalog rig foot or wrist missing");
      const vectors=[a.root.position,a.pivot.position,c.leg.tip.getWorldPosition(new Vector3()),c.arm.tip.getWorldPosition(new Vector3())];
      assert.ok(vectors.every(v=>v.toArray().every(Number.isFinite)));
      min.boots=Math.min(min.boots,vectors[2].y-a.root.position.y);
      if(a===pair[0])min.riderKnees=Math.min(min.riderKnees,c.leg.lower.getWorldPosition(new Vector3()).y-a.root.position.y);
    }
    samples++;
  };
  try {
    track({act:"punch",guard:true});
    for(let n=0;n<55&&!top.matPlay?.freestyle;n++)track();
    assert.equal(top.mode,"mat");
    assert.ok(top.matPlay?.freestyle);
    track({act:"punch"});
    for(let n=0;n<16&&!hit();n++)track();
    const event=hit();
    assert.equal(event?.outcome,guarded?"block":"hit");
    assert.deepEqual([event.attacker,event.defender],[0,1]);
    for(let n=0;n<15;n++)track();
    track({act:"grapple"});assert.ok(top.matPlay?.freeHold);
    for(let n=0;n<12;n++)track();
    track({act:"grapple"});assert.equal(top.matPlay?.freeHold,null);
    track({act:"dodge"});
    assert.equal(top.mode,"ready");
    assert.equal(bottom.mode,"down");
    assert.deepEqual([...observed],["mounted","strike","hold"]);
    assert.ok(samples>=30);
    return {ids,mode:guarded?"guard":"passive",samples,contactTick:event.t,outcome:event.outcome,
      landmarkMm:Object.fromEntries(Object.entries(min).map(([k,v])=>[k,Math.round(v*1000)]))};
  } finally {for(const actor of pair)actor.release();}
}
test("pinned Atlas and Nova catalog rigs retain finite Open Mat poses in both roles",()=>{
  for(const ids of [["atlas","nova"],["nova","atlas"]])for(const guard of [false,true]) {
    const report=run(ids,guard);
    if(process.env.OPEN_MAT_RIG_REPORT)console.log(report);
  }
});

// Follow consecutive authored beats at their earliest legal cadence, then
// release a sustained hold. Distances below are joint proxies in meters.
const point=node=>node.getWorldPosition(new Vector3());
function sequence(ids,guard,reduced){
  const m=createMatch({rules:39,ids,mode:"training",drill:"mat",closeStart:true});
  const actors=ids.map(id=>buildActor(id,scene.get(id)));
  const [rider,receiver]=actors;
  const commands={0:"punch",37:"punch",50:"kick",63:"smack",76:"slam",97:"headbutt",121:"grapple",139:"grapple"};
  const events=[];
  let previous,maxSwitch=0,maxStep=0,minHand=Infinity,minKnee=Infinity;
  try {
    for(let t=0;t<=150;t++){
      const act=commands[t];
      stepMountPractice(m,[{act,guard:t===0},{guard}]);
      const state=JSON.stringify(m);
      poseCard(actors,m,false,reduced);
      assert.equal(JSON.stringify(m),state);
      const hands=rider.contacts.map(c=>point(c.arm.tip));
      if(t>=35){
        for(const [i,c] of rider.contacts.entries()){
          const delta=hands[i].distanceTo(previous[i]);
          if(act)maxSwitch=Math.max(maxSwitch,delta);
          maxStep=Math.max(maxStep,delta);
          minHand=Math.min(minHand,hands[i].y-rider.root.position.y);
          minKnee=Math.min(minKnee,point(c.leg.lower).y-rider.root.position.y);
          assert.ok(Math.abs(point(c.arm.upper).distanceTo(point(c.arm.lower))-c.arm.first)<.001);
        }
      }
      previous=hands;
      const hit=m.events.findLast(e=>e.t===m.tick && e.outcome && e.move?.startsWith("mat_"));
      if(!hit)continue;
      const lead=rider.contacts.find(c=>c.side===hit.side).arm;
      const shield=receiver.contacts.find(c=>c.side===-hit.side).arm;
      const elbow=hit.move==="mat_elbow",brow=hit.move==="mat_headbutt";
      const tool=point(brow?rider.bones.head:elbow?lead.lower:lead.tip);
      const face=point(receiver.bones.head);
      const target=guard?point(shield.tip).lerp(point(shield.lower),.36):
        hit.zone==="body"?point(receiver.bones.chest):face;
      events.push({t,move:hit.move,gap:tool.distanceTo(target),head:tool.distanceTo(face)});
      assert.equal(hit.outcome,guard?"block":"hit");
    }
    return {events,maxSwitch,maxStep,minHand,minKnee};
  } finally {for(const actor of actors)actor.release();}
}
test("mounted strikes change sides from a fitted post and release both wrists continuously",()=>{
  for(const ids of [["atlas","nova"],["nova","atlas"]])for(const guard of [false,true]){
    for(const reduced of [false,true]){
      const report=sequence(ids,guard,reduced);
      if(process.env.OPEN_MAT_RIG_REPORT)console.log(JSON.stringify({ids,guard,reduced,...report}));
      assert.deepEqual(report.events.map(e=>e.t),[43,56,69,86,109]);
      assert.ok(report.maxSwitch<.045 && report.maxStep<.28,JSON.stringify(report));
      assert.ok(report.minHand>.07 && report.minKnee>.11,JSON.stringify(report));
      const elbow=report.events[3],brow=report.events[4];
      assert.ok(elbow.gap<.17,JSON.stringify(elbow));
      assert.ok(brow.head>.18 && brow.head<.355,JSON.stringify(brow));
      if(guard)assert.ok(brow.head>.28 && brow.gap<brow.head);
    }
  }
});
