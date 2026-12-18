import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {createMatch,stepMountPractice} from "../src/simulation.js";
import {buildActor} from "../src/actors.js";
import {poseCard} from "../src/ensemble.js";
import art from "../src/data/visuals.json" with {type:"json"};
const ids=["chad","dale"];
const catalog=await Promise.all(ids.map(async id=>{
 const data=await readFile(new URL("../public"+art.fighters[id].model,import.meta.url));
 assert.equal(data.readUInt32LE(0),0x46546c67);
 return (await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),"")).scene;
}));
function measure(seat,act,guard) {
 const m=createMatch({rules:39,ids,mode:"training",drill:"mat",closeStart:true});
 const [a,d]=[m.players[seat],m.players[1-seat]];
 Object.assign(a,{mode:"ready",x:0,z:-1.35,angle:0,stamina:100});
 Object.assign(d,{mode:"down",age:30,duration:150,landed:true,x:0,z:.55,angle:0,stamina:90,hp:100});
 const advance=(offense={},defense={})=>stepMountPractice(m,{[seat]:offense,[1-seat]:defense});
 const actors=ids.map((id,i)=>buildActor(id,catalog[i]));
 function render(){
  const state=JSON.stringify(m);
  poseCard(actors,m,false);
  assert.equal(JSON.stringify(m),state);
  const r=actors[1-seat];
  return {q:r.pivot.quaternion.clone(),shock:r.matBeat?.shock};
 }
 try {
  advance({act:"jump"});render();
  for(let n=0;n<42&&!a.matPlay?.landed;n++){advance();render();}
  assert.ok(a.matPlay?.landed);
  for(let n=0;n<18;n++){advance();render();}
  advance({act},{guard});render();
  let e;
  for(let n=0;n<14&&!e;n++){
   advance({},{guard});
   e=m.events.findLast(e=>e.mat && /^mat_/.test(e.move) && ["hit","block"].includes(e.outcome));
   if(!e)render();
  }
  assert.equal(e?.outcome,guard?"block":"hit");
  assert.equal(e.zone,act==="kick"?"body":"head");
  if(act==="smack")assert.equal(e.move,"mat_smack");
  const at=render();
  for(let n=0;n<2;n++){advance({},{guard});render();}
  advance({},{guard});const after=render();
  return {tick:e.t,angle:at.q.angleTo(after.q),shock:after.shock};
 } finally {for(const a of actors)a.release();}
}
test("actual free mount head and torso hits read differently from guard on each catalog rig",()=>{
 for(const seat of [0,1]){
  const clean=measure(seat,"punch",false),body=measure(seat,"kick",false),guard=measure(seat,"punch",true),smack=measure(seat,"smack",false);
  if(process.env.MOUNT_FIT_REPORT) console.log({seat,clean,body,guard,smack});
  assert.equal(clean.tick,guard.tick);
  assert.equal(clean.tick,body.tick);
  assert.ok(clean.angle>guard.angle+.04);
  assert.ok(body.angle>guard.angle+.025);
  assert.ok(smack.angle>clean.angle+.025);
  assert.ok(guard.shock<clean.shock*.5);
 }
});
