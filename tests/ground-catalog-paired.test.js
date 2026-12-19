// tests/ground-catalog-paired.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {advanceMat,matOption} from "../src/mat-exchange.js";
import {groundMoves,groundCalls} from "../src/ground-move-catalog.js";
function fixture(seat){
 const a={slot:seat,id:"chad",rules:39,mode:"ready",x:0,z:-1.35,angle:0,stamina:100,hype:0,hits:0,age:20};
 const p={slot:1-seat,id:"dale",rules:39,mode:"down",x:0,z:.55,angle:0,stamina:90,hp:100,poise:90,blocks:0,age:30,duration:180,landed:true};
 const players=seat?[p,a]:[a,p],m={version:39,phase:"live",tick:0,serial:0,players,events:[],objects:[],table:{broken:true},options:{mode:"singles",venue:"dome"}};
 const state=(f,mode,duration=0,action=null,target=null)=>Object.assign(f,{mode,duration,action,target,age:0,matPlay:null,actionInstance:(f.actionInstance??0)+1});
 const api={state,ready:f=>state(f,"ready"),terminal:()=>{},damage:(_m,_f,_p,def)=>def.damage,qualify:()=>{},
  emit:(_m,type,f,p,label)=>{const event={n:++m.serial,t:m.tick,type,slot:f.slot,target:p.slot,label};m.events.push(event);return event;}};
 const tick=(attack={},defend={},local=true)=>{m.tick++;return advanceMat(m,seat?[defend,attack]:[attack,defend],api,local);};
 return {m,a,p,tick};
}
for(const [id,def] of Object.entries(groundMoves))test(id+" owns both seats, charges once and resolves hit, block or evade",()=>{
 for(const seat of [0,1])for(const outcome of ["hit","block","evade"]){
  const {m,a,p,tick}=fixture(seat),call=groundCalls(m,a,p,matOption(m,a,p),true).find(o=>o.id===id);
  assert.equal(call.enabled,true);
  assert.equal(tick({...call.command,pressId:1}),3);assert.equal(a.action,id);assert.equal(p.target,seat);
  assert.equal(a.stamina,100-def.cost);
  for(let i=0;i<def.contact;i++)tick({},outcome==="block"?{guard:true}:outcome==="evade"&&i===0?{act:"dodge",x:1,z:0}:{});
  const event=m.events.findLast(e=>e.move===id&&e.outcome);
  assert.equal(event?.outcome,outcome);assert.equal(event.attacker,seat);assert.equal(event.defender,1-seat);
  assert.equal(p.hp,outcome==="hit"?100-def.damage:100);
  assert.equal(a.inputReceipts.filter(r=>r.pressId===1&&r.status==="started").length,1);
  assert.equal(m.events.filter(e=>e.move===id&&e.outcome).length,1);
  const ordinary=fixture(seat);assert.equal(ordinary.tick({...call.command,pressId:1},{},false),0);
  assert.notEqual(ordinary.a.action,id);
 }
});
