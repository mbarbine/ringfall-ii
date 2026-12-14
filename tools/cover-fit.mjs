// tools/cover-fit.mjs
// Measure contact after the same pose passes used by the arena, including
// real kick-out taps. These are landmark residuals, not a mesh quality score.
import {readFile} from "node:fs/promises";
import {Vector3} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {createMatch,step,currentRules} from "../src/simulation.js";
import {buildActor} from "../src/actors.js";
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
for(const rules of new Set([29,30,31,32,currentRules])){
  const results={wrist:[],post:[],chest:[],knee:[],hipGap:[],heads:[]};
  let cases=0;
  for(let i=0;i<ids.length;i++)for(const angle of [0,1.23,2.53])for(const side of [-1,1]){
    const pair=[ids[i],ids[i^1]],actors=pair.map(id=>rigs.get(id)),[o,r]=actors;
    const m=createMatch({rules,ids:pair,venue:"dome",seed:424});
    const [a,d]=m.players,cos=Math.cos(angle),sin=Math.sin(angle);
    Object.assign(d,{x:0,z:0,angle,mode:"down",landed:true,age:30,duration:240,hp:23});
    Object.assign(a,{x:-side*cos-.88*sin,z:side*sin-.88*cos,angle:angle+side*Math.PI/2});
    let samples=0;
    for(let t=0;t<160;t++){
      step(m,[t===4?{act:"action"}:{},[4,22,41,57,72,87].includes(m.pin?.age)?{act:"jump"}:{}]);
      poseCard(actors,m);
      if(!m.pin?.age)continue;
      const index=a.pressSide===1?0:1;
      const knee=point(r.contacts[index].leg.lower);
      results.wrist.push(point(o.contacts[index].arm.tip).distanceTo(knee));
      results.post.push(Math.abs(point(o.contacts[1-index].arm.tip).y-o.root.position.y-.08));
      results.hipGap.push(point(o.bones.pelvis).distanceTo(knee));
      results.chest.push(point(o.bones.chest).distanceTo(point(r.bones.chest)));
      results.heads.push(point(o.bones.head).distanceTo(point(r.bones.head)));
      for(const c of o.contacts)results.knee.push(Math.abs(point(c.leg.lower).y-o.root.position.y-.108));
      samples++;
    }
    assert.ok(samples>=60);
    cases++;
  }
  if(rules>=30) {
    assert.ok(Math.max(...results.wrist)<.115,"Hook slipped during a bridge");
    assert.ok(Math.max(...results.post)<.015,"Supporting wrist left the deck");
    assert.ok(Math.min(...results.hipGap)>.30,"Hooked knee crossed the pelvis");
    assert.ok(Math.min(...results.heads)>.34,"Heads collided");
  }
  console.log({rules,cases,frames:results.wrist.length});
  for(const [key,values] of Object.entries(results)){
    assert.ok(values.every(Number.isFinite));
    values.sort((a,b)=>a-b);
    console.log(key,"mm min/median/p95/max",...[0,.5,.95,1].map(p=>Math.round(1000*values[Math.floor(p*(values.length-1))])));
  }
}
