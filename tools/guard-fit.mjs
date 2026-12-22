// tools/guard-fit.mjs
// Check palm clearances in close guard on the same bones as the arena.
import {readFile} from "node:fs/promises";
import {Vector3} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {createMatch,step,currentRules} from "../src/simulation.js";
import {buildActor} from "../src/actors.js";
import {guardPolicy} from "../src/guard-response.js";
import {poseCard} from "../src/ensemble.js";
import art from "../src/data/visuals.json" with {type:"json"};
import assert from "node:assert/strict";
const point=bone=>bone.getWorldPosition(new Vector3());
const ids=["mondo","holly_claw","chad","nova","dale","chad_young"];
const rigs=new Map();
for(const id of ids){
  const data=await readFile(new URL("../public"+art.fighters[id].model,import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),"");
  rigs.set(id,buildActor(id,scene));
}
import {palmCenter} from "../src/contact-patches.js";
const checks=[...new Set([29,30,31,32,currentRules])].flatMap(rules=>
  rules>=30?[[rules,false],[rules,true]]:[[rules,false]]);
checks.push([currentRules,false,guardPolicy],[currentRules,true,guardPolicy]);
for(const [rules,afterBlock,policy] of checks){
  const palms=[],knuckles=[],faces=[];
  for(const id of ids)for(const other of ids)if(id!==other) {
    const actors=[rigs.get(id),rigs.get(other)];
    for(const angle of [0,1.28])for(const gap of [.65,.81,.97]) {
      const m=createMatch({rules,ids:[id,other],venue:"dome",seed:424,guardPolicy:policy});
      for(const [index,p] of m.players.entries()) {
        if(afterBlock)p.guardContact={t:-20,side:index?1:-1,force:.72};
        const off=gap*(index-.5);
        Object.assign(p,{x:Math.sin(angle)*off,z:Math.cos(angle)*off,angle:angle+Math.PI*index});
      }
      for(let t=0;t<34;t++){
        step(m,[{guard:true},{guard:true}]);
        poseCard(actors,m);
        if(t<14)continue;
        const hands=actors.map(a=>a.contacts.map(c=>palmCenter(c.arm,new Vector3())));
        for(const p of hands[0])for(const q of hands[1])palms.push(p.distanceTo(q));
        for(const [i,h] of hands.entries())for(const p of h) {
          faces.push(p.distanceTo(point(actors[i].bones.head)));
          knuckles.push(p.distanceTo(point(actors[1-i].bones.head)));
        }
      }
    }
  }
  for(const [key,v] of Object.entries({palms,faces,knuckles})){
    v.sort((a,b)=>a-b);
    assert.ok(v.every(Number.isFinite));
    if(rules>=30)assert.ok(v[0]>.10,key+" guard clearance");
    console.log(rules,policy??"classic",afterBlock?"after block":"fresh",key,v.length,"mm min/p05/median",...[0,.05,.5].map(p=>Math.round(1000*v[Math.floor(p*(v.length-1))])),"below 90 mm",v.filter(x=>x<.09).length);
  }
}
