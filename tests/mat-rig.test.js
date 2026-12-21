// tests/mat-rig.test.js
// Inspect actual skinned rigs so clean simulation contacts cannot hide a
// raised striking elbow, crossed apron grips or feet below the canvas.
import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { Line3, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { buildActor } from "../src/actors.js";
import { poseCard } from "../src/ensemble.js";
import { createMatch,step } from "../src/simulation.js";
import { actions,blows } from "../src/mat-exchange.js";
import art from "../src/data/visuals.json" with {type:"json"};

const commands={elbow_drop:{act:"punch"},leg_drop:{act:"kick"},
  head_plunge:{act:"kick",guard:true},mount:{act:"punch",guard:true},
  hair_drag:{act:"grapple"},pull_out:{act:"grapple"}};
const point=bone=>bone.getWorldPosition(new Vector3());
async function rig(id) {
  const bytes=await readFile(new URL("../public"+art.fighters[id].model,import.meta.url));
  const data=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
  const {scene}=await new GLTFLoader().parseAsync(data,"");
  return buildActor(id,scene);
}

test("ground drops, hair grips, mounted strikes and apron pulls keep contact on fitted bodies",async()=>{
  const metrics={dropGap:0,mountGap:0,hairGap:0,ankleGap:0,hipStep:0,lowestFoot:Infinity};
  for(const ids of [["chad","dale"],["chelsea","atlas"],["atlas","chelsea"]]) {
    const actors=await Promise.all(ids.map(rig));
    try {
      for(const [id,command] of Object.entries(commands)) {
        const m=createMatch({mode:"training",drill:id==="pull_out"?"apron":"mat",ids});
        m.options.mode="singles";
        poseCard(actors,m);
        let previous=actors.map(a=>point(a.bones.pelvis));
        step(m,{0:command,1:{}});poseCard(actors,m);
        previous=actors.map(a=>point(a.bones.pelvis));
        const a=m.players[0],def=actions[id],label=ids.join("/")+"/"+id;
        while(a.mode==="mat") {
          step(m,{0:id==="mount"?{act:"punch"}:{},1:{}});poseCard(actors,m);
          const current=actors.map(actor=>point(actor.bones.pelvis));
          for(let slot=0;slot<2;slot++) {
            const actor=actors[slot];
            const travel=current[slot].distanceTo(previous[slot]);
            metrics.hipStep=Math.max(metrics.hipStep,travel);
            assert.ok(travel<.18,label+"/"+m.tick+"/"+slot+" discontinuous pelvis "+travel);
            for(const c of actor.contacts) {
              const foot=point(c.leg.tip).y-actor.root.position.y;
              metrics.lowestFoot=Math.min(metrics.lowestFoot,foot);
              assert.ok(foot>.055,label+" boot below the surface: "+foot);
              for(const limb of [c.arm,c.leg]) {
                const first=point(limb.upper).distanceTo(point(limb.lower));
                const second=point(limb.lower).distanceTo(point(limb.tip));
                assert.ok(Math.abs(first-limb.first)<1e-6,label+" upper bone stretch");
                assert.ok(Math.abs(second-limb.second)<1e-6,label+" lower bone stretch");
              }
            }
          }
          previous=current;
          if(a.mode!=="mat")continue;
          const side=a.matPlay.side;
          const lead=actors[0].contacts[side>0?1:0];
          if(a.age===def.contact && ["elbow_drop","leg_drop","head_plunge"].includes(id)) {
            const torso=new Line3(point(actors[1].bones.pelvis),point(actors[1].bones.chest));
            const contact=id==="elbow_drop"?point(lead.arm.lower):
              id==="leg_drop"?point(lead.leg.tip):point(actors[0].bones.head);
            const gap=torso.closestPointToPoint(contact,true,new Vector3()).distanceTo(contact);
            if(id==="leg_drop") {
              const calf=point(lead.leg.lower).lerp(contact,.65);
              assert.ok(torso.closestPointToPoint(calf,true,new Vector3()).distanceTo(calf)<.32,label+" calf misses torso");
            }
            metrics.dropGap=Math.max(metrics.dropGap,gap);
            assert.ok(gap<.32,label+" misses torso: "+gap);
          }
          if(id==="mount"&&blows.includes(a.age)) {
            const side=a.age===66?-a.matPlay.side:a.matPlay.side;
            const hand=actors[0].contacts[side>0?1:0].arm.tip;
            const gap=point(hand).distanceTo(point(actors[1].bones.head));
            metrics.mountGap=Math.max(metrics.mountGap,gap);
            assert.ok(gap<.21,label+" mounted strike misses: "+gap);
            assert.ok(Math.cos(a.angle-m.players[1].angle-Math.PI)>.99,
              label+" must face the receiver's head");
          }
          if(["hair_drag","pull_out"].includes(id)&&a.age>=def.contact&&a.age<=def.end-9) {
            for(const c of actors[0].contacts) {
              const target=id==="hair_drag"?actors[1].bones.head:
                actors[1].contacts[c.side>0?0:1].leg.tip;
              const gap=point(c.arm.tip).distanceTo(point(target));
              const metric=id==="hair_drag"?"hairGap":"ankleGap";
              metrics[metric]=Math.max(metrics[metric],gap);
              assert.ok(gap<(id==="hair_drag"?.14:.20),label+" loses the grip: "+gap);
            }
          }
        }
      }
    } finally {for(const actor of actors)actor.release();}
  }
  console.log("Ground rig maxima (m)",metrics);
});

test("current covers seat the sternum across the chest and keep a hand on the folded knee",async()=>{
  for(const ids of [["chad","chad_young"],["chelsea","atlas"],["atlas","chelsea"]]) {
    const actors=await Promise.all(ids.map(rig)),[a,d]=actors;
    try {
      for(const side of [-1,1]) {
        const m=createMatch({ids,venue:"yard"}),[f,p]=m.players;
        m.tick=1900;
        Object.assign(p,{x:0,z:0,angle:0,mode:"down",landed:true,hp:28,age:30,duration:280});
        Object.assign(f,{x:-side,z:-.88,angle:side*Math.PI/2});
        for(let i=0;i<150;i++) {
          step(m,[i===3?{act:"action"}:{},{}]);
          poseCard(actors,m);
          if(!m.pin?.age)continue;
          const delta=point(a.bones.chest).sub(point(d.bones.chest));
          const index=side===1?0:1;
          const grip=point(a.contacts[index].arm.tip).distanceTo(point(d.contacts[index].leg.lower));
          assert.ok(delta.y>.236 && delta.y<.397,ids+" chest height "+delta.y);
          assert.ok(Math.hypot(delta.x,delta.z)<.192,ids+" chest offset "+delta.toArray());
          assert.ok(grip<.185,ids+" lost knee "+grip);
        }
        assert.ok(m.pin.age>60);
      }
    } finally { actors.forEach(a=>a.release()); }
  }
});

test("mounted body hooks reach the fitted chest and a bridge keeps both pelvis paths continuous",async()=>{
  for(const ids of [["chad","dale"],["chelsea","atlas"],["atlas","chelsea"]]) {
    const actors=await Promise.all(ids.map(rig));
    try {
      const m=createMatch({mode:"training",drill:"mat",ids});
      m.options.mode="singles";
      step(m,{0:commands.mount,1:{}});poseCard(actors,m);
      const a=m.players[0];
      let last=actors.map(actor=>point(actor.bones.pelvis)),contacts=0;
      while(a.mode==="mat" && m.tick<145) {
        const t=a.age+1;
        step(m,{0:{act:"kick"},1:t===66?{guard:true}:t===70?{guard:true,act:"grapple"}:{}});
        poseCard(actors,m);
        const current=actors.map(actor=>point(actor.bones.pelvis));
        current.forEach((hip,i)=>{
          const jump=hip.distanceTo(last[i]);
          assert.ok(jump<.18,ids+" "+t+" seat "+i+" hip jump "+jump);
        });
        last=current;
        if(t===45 || t===66) {
          const side=(t===66?-1:1)*a.matPlay.side;
          const hand=actors[0].contacts[side>0?1:0].arm.tip;
          const guard=actors[1].contacts.find(c=>c.side===-side).arm;
          const forearm=new Line3(point(guard.lower),point(guard.tip));
          const target=t===66?forearm.closestPointToPoint(point(hand),true,new Vector3()):point(actors[1].bones.chest);
          const gap=point(hand).distanceTo(target);
          assert.ok(gap<.24,ids+" beat "+t+" gap "+gap);
          contacts++;
        }
      }
      assert.equal(contacts,2);
      assert.equal(a.mode,"stun");
    } finally {actors.forEach(actor=>actor.release());}
  }
});

test("the follow step loads the knee and both feet clear the mat through the planted approach",async()=>{
  let gap=0,lowest=Infinity;
  for(const ids of [["chad","dale"],["chelsea","atlas"],["atlas","chelsea"]]){
    const actors=await Promise.all(ids.map(rig));
    try {
      const m=createMatch({mode:"training",drill:"pursuit",ids});
      const [a]=m.players;
      let previous;
      for(let t=0;t<75;t++) {
        step(m,{0:t===0||t===11?{act:"action"}:{}});
        poseCard(actors,m);
        if(a.mode!=="attack")break;
        const hip=point(actors[0].bones.pelvis);
        if(previous)gap=Math.max(gap,hip.distanceTo(previous));
        previous=hip;
        for(const c of actors[0].contacts){
          const ankle=point(c.leg.tip);
          lowest=Math.min(lowest,ankle.y-actors[0].root.position.y);
          assert.ok(Number.isFinite(ankle.x+ankle.y+ankle.z));
        }
      }
      assert.equal(a.mode,"throw");
    } finally {actors.forEach(actor=>actor.release());}
  }
  assert.ok(lowest>.04,"ankle under mat "+lowest);
  assert.ok(gap<.14,"abrupt weight shift "+gap);
  console.log("Follow step maximum hip motion",gap,"minimum ankle clearance",lowest);
});
