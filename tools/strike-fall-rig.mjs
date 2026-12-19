// Sample actual Chad and Dale rigs through the same pose passes as the arena.
import {readFile} from "node:fs/promises";
import assert from "node:assert/strict";
import {Vector3} from "three";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {createMatch,step} from "../src/simulation.js";
import {buildActor} from "../src/actors.js";
import {poseCard} from "../src/ensemble.js";
import {localCombatCommand} from "../src/local-combat-context.js";
import {venues} from "../src/league.js";
import art from "../src/data/visuals.json" with {type:"json"};

const ids=["chad","dale"],rigs=[];
const strikeContact=process.argv.includes("--situational")?"situational-v1":undefined;
for(const id of ids){
  const data=await readFile(new URL("../public"+art.fighters[id].model,import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),"");
  rigs.push(buildActor(id,scene));
}
for(const slot of [0,1])for(const light of [false,true]){
  for(const [kind,level,poise,wear,angle] of [
    ["check",1,100,0,-Math.PI/2],["knee",1,48,.6,-Math.PI/2],["knees",1,25,.6,-Math.PI/2],
    ["forward",-1,20,0,Math.PI/2],["side",-1,20,0,0],["backward",-1,20,0,-Math.PI/2],
  ]){
    const m=createMatch({rules:39,mode:"singles",strikeFalls:true,strikeContact,ids,venue:"dome",closeStart:true,seed:17});
    const f=m.players[slot],p=m.players[1-slot],rig=rigs[1-slot];
    Object.assign(f,{x:-.39,z:0,angle:Math.PI/2,stamina:100});
    Object.assign(p,{x:.39,z:0,angle,mode:"stun",duration:120,poise,legHit:wear?{t:0,side:-1,load:wear}:null});
    rigs.forEach(r=>{r.lightRig=light;});
    poseCard(rigs,m);
    step(m,{[slot]:localCombatCommand(m,f,p,{act:"kick",x:0,z:level,pressId:1},venues.dome,()=>false),[1-slot]:{}});
    let samples=0,low=Infinity,previous=null,jump=0;
    for(let i=0;i<72;i++){
      poseCard(rigs,m);
      if(p.reaction?.strikeFall || p.downStrikeFall){
        const points=[rig.bones.head,...rig.contacts.flatMap(c=>[c.leg.lower,c.leg.tip,c.arm.tip])]
          .map(b=>b.getWorldPosition(new Vector3()));
        const floor=rig.root.position.y;
        assert.ok(points.every(v=>v.toArray().every(Number.isFinite)));
        low=Math.min(low,...points.map(v=>v.y-floor));
        if(previous)jump=Math.max(jump,points[0].distanceTo(previous));
        previous=points[0];
        samples++;
      }
      step(m,{0:{},1:{}});
    }
    assert.ok(samples>=7);
    assert.ok(low>=0,`joint below mat: ${slot} ${kind} ${low}`);
    assert.ok(jump<.28,`single-tick head jump: ${slot} ${kind} ${jump}`);
    console.log({slot,light,kind,samples,lowestMm:Math.round(low*1000),maxHeadStepMm:Math.round(jump*1000)});
  }
}
