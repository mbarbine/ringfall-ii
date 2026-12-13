// tools/contact-card.mjs
import {readFile} from "node:fs/promises";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {Vector3} from "three";
import {buildActor} from "../src/actors.js";
import {poseCard} from "../src/ensemble.js";
import art from "../src/data/visuals.json" with {type:"json"};
import {roster} from "../src/league.js";
import {createMatch,step} from "../src/simulation.js";
const rigs=new Map(),rows={},worst={},vec=new Vector3();
for(const {id} of roster){
  const bytes=await readFile(new URL("../public"+art.fighters[id].model,import.meta.url));
  const rig=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),"");
  rigs.set(id,buildActor(id,rig.scene));
}
let pairs=0;
function record(key,value,ids,age) {
  if(!Number.isFinite(value))throw Error(key+" "+ids);
  (rows[key]??=[]).push(value);
  if(!worst[key] || value>worst[key].value)worst[key]={ids,age,value};
}
for(const a of roster)for(const b of roster)if(a!==b){
  const ids=[a.id,b.id],m=createMatch({ids,venue:"dome",seed:101,rules:26});
  m.players[0].x=-.53;m.players[1].x=.53;
  const actors=ids.map(id=>rigs.get(id));
  const feet=actors.flatMap(actor=>actor.contacts.map(c=>c.leg.tip));
  const start=[];
  const prior={};
  for(const actor of actors)actor.patchSample=(name,side,{signed,distance})=>{
    const age=m.players[0].age;
    if(age<10)return;
    record(name,distance*1000,ids,age);
    record("signedDepth",Math.max(0,-signed*1000),ids,age);
    prior[name]=signed<-.025?(prior[name]??0)+1:0;
    record("penetrationTicks",prior[name],ids,age);
  };
  for(let t=0;t<32;t++){
    step(m,[!t?{act:"grapple"}:{},{}]);
    if(m.players[0].mode!=="grip")throw Error("Entry lost "+ids);
    poseCard(actors,m);
    const age=m.players[0].age;
    if(age<10)continue;
    feet.forEach((foot,i)=>{
      foot.getWorldPosition(vec);
      start[i]??=vec.clone();
      record("bootTravel",vec.distanceTo(start[i])*1000,ids,age);
    });
  }
  pairs++;
}
const stats={};
for(const [key,values] of Object.entries(rows)){
  values.sort((a,b)=>a-b);
  stats[key]={n:values.length,p50:values[Math.floor(values.length*.5)],p95:values[Math.floor(values.length*.95)],max:worst[key]};
}
console.log(JSON.stringify({pairs,stats}));
