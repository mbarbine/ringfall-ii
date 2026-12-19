// tests/slam-control-regression.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step,cleanInput,canCover} from "../src/simulation.js";
import {venues} from "../src/league.js";
import {rushRoute} from "../src/breakneck.js";
import {simpleCombatInput} from "../src/simple-combat-input.js";
import {orphanedPairs} from "../src/pair-recovery.js";
const quiet={x:0,z:0};
function make(slot=0,gap=1.1){
 const m=createMatch({ids:["chad","dale"],seed:418001,venue:"dome",mode:"singles",closeStart:true});
 const f=m.players[slot],p=m.players[1-slot];
 Object.assign(f,{x:-gap/2,z:0,angle:Math.PI/2,mode:"ready",speed:0,vx:0,vz:0,stamina:100});
 Object.assign(p,{x:gap/2,z:0,angle:-Math.PI/2,mode:"ready",speed:0,vx:0,vz:0,stamina:100});
 return {m,f,p,slot};
}
function tick(c,raw={}){
 const {m,f,p,slot}=c,cmd=simpleCombatInput(m,f,p,cleanInput(raw,m.version),venues[m.options.venue],rushRoute,canCover);
 step(m,{[slot]:cmd,[1-slot]:quiet});
}
function run(c,n){for(let i=0;i<n&&c.m.phase==="live";i++)tick(c);}
for(const slot of [0,1])for(const entry of ["ready","grip","carry","down"])test("one Slam produces a resolved landing: "+slot+" "+entry,()=>{
 const c=make(slot),{f,p,m}=c;
 if(entry==="grip"){tick(c,{act:"grapple",pressId:1});assert.equal(f.mode,"grip");}
 if(entry==="carry"||entry==="down")Object.assign(p,{mode:"down",age:20,duration:180,landed:true});
 if(entry==="carry"){tick(c,{act:"prop",pressId:1});assert.equal(f.mode,"carrier");}
 tick(c,{act:"slam",pressId:2});run(c,150);
 assert.ok(f.inputReceipts.some(r=>r.pressId===2&&r.status==="started"),JSON.stringify(f.inputReceipts));
 assert.ok(m.events.some(e=>e.slot===slot&&e.target===1-slot&&e.type==="throw"&&e.outcome==="hit"),JSON.stringify(m.events.slice(-8)));
 assert.ok(p.hp<100);assert.ok(!["held","grip","carrier","carried","throw","thrown"].includes(f.mode));
});
for(const slot of [0,1])for(const act of ["punch","kick"])test("physical press produces a hit: "+slot+" "+act,()=>{
 const c=make(slot,act==="kick"?1.2:1.0);tick(c,{act,pressId:1});run(c,50);
 assert.ok(c.f.inputReceipts.some(r=>r.pressId===1&&r.status==="started"));
 assert.ok(c.m.events.some(e=>e.slot===slot&&e.target===1-slot&&e.outcome==="hit"));
});
for(const slot of [0,1])for(const mode of ["held","thrown","grip","throw","carrier","carried"])test("orphan recovers: "+slot+" "+mode,()=>{
 const c=make(slot);Object.assign(c.f,{mode,age:90,duration:65,target:1-slot});
 tick(c);assert.equal(c.f.mode,"ready");assert.ok(c.m.events.some(e=>e.pairRecovery));
});
test("valid reciprocal pairs are not interrupted, including a cross-rope throw",()=>{
 for(const [a,b] of [["grip","held"],["throw","thrown"],["carrier","carried"]]){
  const players=[{slot:0,target:1,mode:a,outside:false},{slot:1,target:0,mode:b,outside:true}];
  assert.deepEqual(orphanedPairs(players),[]);
 }
});
for(const slot of [0,1])for(const sx of [-1,1])for(const sz of [-1,1])test("climb and dismount: "+slot+" "+sx+" "+sz,()=>{
 const c=make(slot),v=venues.dome;
 Object.assign(c.f,{x:sx*(v.x-.45),z:sz*(v.z-.45)});Object.assign(c.p,{x:0,z:0});
 tick(c,{act:"corner",pressId:1});assert.equal(c.f.mode,"perched");
 run(c,22);tick(c,{act:"action",pressId:2});assert.equal(c.f.mode,"ready");
});
