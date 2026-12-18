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
  const min={heads:Infinity,boots:Infinity,riderKnees:Infinity,kneeSkin:Infinity};
  const rider=pair[0], meshes=[];
  rider.body.traverse(mesh=>{
    if(!mesh.isSkinnedMesh)return;
    const ii=mesh.geometry.attributes.skinIndex, ww=mesh.geometry.attributes.skinWeight;
    if(!ii||!ww)return;
    for(const c of rider.contacts){
      const bone=mesh.skeleton.bones.indexOf(c.leg.lower);
      if(bone<0)continue;
      const ids=[];
      for(let i=0;i<ii.count;i++)for(let k=0;k<4;k++)if(ii.getComponent(i,k)===bone && ww.getComponent(i,k)>.5){ids.push(i);break;}
      if(ids.length)meshes.push({mesh,bone:c.leg.lower,ids});
    }
  });
  assert.ok(meshes.length,"catalog skin had no readable knee weights");
  const vertex=new Vector3(),center=new Vector3();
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
    // Sample actual posed skin vertices rooted in the knee bones. Ignore
    // distant shin/foot vertices; this is a localized patch, not collision detection.
    rider.root.updateMatrixWorld(true);
    for(const {mesh,bone,ids} of meshes){
      bone.getWorldPosition(center);
      for(const i of ids){
        mesh.getVertexPosition(i,vertex);mesh.localToWorld(vertex);
        if(vertex.distanceToSquared(center)<.15**2)min.kneeSkin=Math.min(min.kneeSkin,vertex.y-rider.root.position.y);
      }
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
    assert.ok(Number.isFinite(min.kneeSkin));
    assert.ok(min.kneeSkin>=-.005, ids[0]+" rider knee skin crossed deck tolerance");
    return {ids,mode:guarded?"guard":"passive",samples,contactTick:event.t,outcome:event.outcome,
      landmarkMm:Object.fromEntries(Object.entries(min).map(([k,v])=>[k,Math.round(v*1000)]))};
  } finally {for(const actor of pair)actor.release();}
}
test("pinned Atlas and Nova catalog rigs keep the measured knee skin near the deck surface in both roles",()=>{
  for(const ids of [["atlas","nova"],["nova","atlas"]])for(const guard of [false,true]) {
    const report=run(ids,guard);
    if(process.env.OPEN_MAT_RIG_REPORT)console.log(report);
  }
});
