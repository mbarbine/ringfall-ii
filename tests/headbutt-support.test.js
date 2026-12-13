// tests/headbutt-support.test.js
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {Vector3} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {buildActor} from "../src/actors.js";
import {poseCard} from "../src/ensemble.js";
import {createMatch,step} from "../src/simulation.js";
import art from "../src/data/visuals.json" with {type:"json"};

const point=bone=>bone.getWorldPosition(new Vector3());
async function rig(id) {
  const bytes=await readFile(new URL("../public"+art.fighters[id].model,import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),"");
  return buildActor(id,scene);
}

test("Guard and Grab keeps a supporting boot below the head contact between short and tall rigs",async()=>{
  const evidence=[];
  for(const ids of [["chelsea","atlas"],["atlas","chelsea"],["chad","dale"]]) {
    const actors=await Promise.all(ids.map(rig));
    try {
      for(const rules of [21,22])for(const range of [.85,1.1]) {
        const m=createMatch({ids,rules}),[a,b]=m.players;
        a.x=-range/2;b.x=range/2;
        for(let tick=0;tick<10;tick++) {step(m,[{},{}]);poseCard(actors,m);}
        step(m,[{act:"grapple",guard:true},{}]);poseCard(actors,m);
        assert.equal(a.action,"headbutt");
        while(!a.hit && m.tick<50) {step(m,[{},{}]);poseCard(actors,m);}
        assert.ok(a.hit && b.hp<100,"the real Guard + Grab command must land");

        const [actor,partner]=actors;
        const support=actor.contacts.map(c=>point(c.leg.tip).y-c.ankle.y);
        const gap=point(actor.bones.head).distanceTo(point(partner.bones.head));
        const context=ids.join("/")+" rules "+rules+" at "+range;
        evidence.push({ids,rules,range,support,gap});
        // A reach adjustment must not lift both boots to make the heads meet.
        assert.ok(Math.min(...support)<.05,context+" floating support "+support);
        assert.ok(Math.min(...support)>-.006,context+" boot below the canvas "+support);
        assert.ok(gap>.18 && gap<.255,context+" head separation "+gap);
        for(const fitted of actors)for(const c of fitted.contacts)for(const chain of [c.arm,c.leg]) {
          assert.ok(Math.abs(point(chain.upper).distanceTo(point(chain.lower))-chain.first)<1e-5,context);
          assert.ok(Math.abs(point(chain.lower).distanceTo(point(chain.tip))-chain.second)<1e-5,context);
        }
      }
    } finally {actors.forEach(a=>a.release());}
  }
  console.log("Headbutt support",evidence);
});
