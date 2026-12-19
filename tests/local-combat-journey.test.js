// tests/local-combat-journey.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step,canCover} from "../src/simulation.js";
import {venues} from "../src/league.js";
import {rushRoute} from "../src/breakneck.js";
import {simpleCombatInput} from "../src/simple-combat-input.js";
const make=()=>createMatch({ids:["chad","dale"],seed:418001,venue:"dome",mode:"singles",closeStart:true});
const quiet={x:0,z:0};
const tick=(m,raw={})=>{
 const [f,p]=m.players;
 const cmd=simpleCombatInput(m,f,p,raw,venues[m.options.venue],rushRoute,canCover);
 step(m,{0:cmd,1:quiet});
 return cmd;
};
test("explicit local corner command reaches actual perch on every post",()=>{
 const v=venues.dome;
 for(const sx of [-1,1])for(const sz of [-1,1]){
  const m=make(),[f,p]=m.players;
  Object.assign(f,{x:sx*(v.x-.45),z:sz*(v.z-.45),mode:"ready",speed:0,vx:0,vz:0});
  Object.assign(p,{x:0,z:0,mode:"ready",speed:0,vx:0,vz:0});
  tick(m,{act:"corner",pressId:1});
  assert.equal(f.mode,"perched",sx+","+sz);
  for(let i=0;i<22;i++)tick(m);
  tick(m,{act:"action",pressId:2});
  assert.equal(f.mode,"ready");
 }
});
test("forward kick preserves a physical edge and reaches the ordinary attack path",()=>{
 const m=make(),[f,p]=m.players;
 Object.assign(f,{x:0,z:0,angle:Math.PI/2,mode:"ready",speed:0,vx:0,vz:0});
 Object.assign(p,{x:1.35,z:0,angle:-Math.PI/2,mode:"ready",speed:0,vx:0,vz:0});
 const cmd=tick(m,{act:"kick",x:1,z:0,pressId:7});
 assert.equal(cmd.act,"kick");assert.equal(cmd.pressId,7);assert.equal(cmd.x,0);
 for(let i=0;i<50;i++)tick(m);
 assert.ok(f.inputReceipts.some(r=>r.pressId===7&&r.status==="started"));
 assert.ok(m.events.some(e=>e.attacker===0&&typeof e.outcome==="string"),"a resolved strike outcome is required, not only an animation");
});
