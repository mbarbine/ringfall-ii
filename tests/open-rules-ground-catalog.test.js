// tests/open-rules-ground-catalog.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,enableOpenRulesExhibition,step,stepOpenRulesExhibition} from "../src/simulation.js";
import {groundMoves,groundCalls} from "../src/ground-move-catalog.js";
import {matOption} from "../src/mat-exchange.js";
for(const [id,def] of Object.entries(groundMoves))test(id+" local contact, block and ordinary exclusion",()=>{
 for(const seat of [0,1])for(const guard of [false,true]){
  const setup=open=>{
   const m=createMatch({rules:39,mode:"singles",ids:["chad","dale"],venue:"dome",closeStart:true});
   if(open)enableOpenRulesExhibition(m);
   const a=m.players[seat],p=m.players[1-seat];
   Object.assign(a,{x:0,z:-1.35,angle:0,stamina:100});
   Object.assign(p,{mode:"down",age:30,duration:180,landed:true,x:0,z:.55,angle:0,stamina:90,hp:100});
   const cmd=groundCalls(m,a,p,matOption(m,a,p),true).find(o=>o.id===id);
   assert.ok(cmd.enabled);return {m,a,p,cmd:cmd.command,tick:(x={},y={})=>(open?stepOpenRulesExhibition:step)(m,{[seat]:x,[1-seat]:y})};
  };
  const open=setup(true),hp=open.p.hp;
  open.tick({...open.cmd,pressId:1},{guard});assert.equal(open.a.action,id);
  for(let i=0;i<def.contact;i++)open.tick({},{guard});
  const event=open.m.events.findLast(e=>e.move===id&&e.outcome);
  assert.equal(event?.outcome,guard?"block":"hit");assert.equal(open.p.hp<hp,!guard);
  const ordinary=setup(false);ordinary.tick({...ordinary.cmd,pressId:1});
  assert.notEqual(ordinary.a.action,id);
 }
});
