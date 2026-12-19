// tests/ground-move-catalog.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {groundMoves,groundChoice,groundCalls,groundCPU} from "../src/ground-move-catalog.js";
import {groundPose} from "../src/local-ground-stomp.js";
import {groundContactResponse} from "../src/ground-contact-response.js";
const m={version:39,phase:"live"},f={mode:"ready",x:0,z:0,stamina:80,stats:{power:85,technique:85}};
const p={mode:"down",hp:90,age:30,duration:160},opt={body:{x:1,z:0}};
test("all four cards resolve distinct legal calls through the same catalog",()=>{
 const cards=groundCalls(m,f,p,opt,true);
 assert.equal(cards.length,4);
 for(const c of cards){
  assert.equal(c.enabled,true);assert.equal(groundChoice(m,f,p,c.command,opt,true),c.id);
  assert.equal(groundChoice(m,f,p,c.command,opt,false),undefined);
  assert.equal(groundChoice(m,{...f,stamina:0},p,c.command,opt,true),undefined);
  assert.equal(groundChoice(m,f,p,{...c.command,guard:true},opt,true),undefined);
  assert.equal(groundChoice(m,f,{...p,outside:true},c.command,opt,true),undefined);
 }
 assert.equal(groundChoice(m,f,p,{act:"slam",x:NaN},opt,true),undefined);
});
test("distinct motion and contact profiles remain bounded, recover and suppress missed recoil",()=>{
 const signatures=new Set();
 for(const [id,def] of Object.entries(groundMoves)){
  const zero=groundPose(id,0,def.contact,def.end),end=groundPose(id,def.end,def.contact,def.end);
  assert.equal(zero.fit,0);assert.equal(end.fit,0);assert.equal(end.load,0);
  assert.equal(groundPose(id,def.contact,def.contact,def.end).fit,1);
  const samples=[];
  for(let i=0;i<=def.end*10;i++){
   const row=groundPose(id,i/10,def.contact,def.end);
   for(const key of ["load","lift","reach","fit"])assert.ok(Number.isFinite(row[key])&&row[key]>=0&&row[key]<=1);
   assert.ok(Number.isFinite(row.height)&&row.height>=.30&&row.height<=1.25);
   samples.push(row.height);
  }
  signatures.add(JSON.stringify(samples));
  const contact={id,side:1,impact:def.contact,impacts:[{t:def.contact}]};
  const hit=groundContactResponse(contact,def.contact+4,def.contact);
  const block=groundContactResponse({...contact,impacts:[{t:def.contact,block:true}]},def.contact+4,def.contact);
  assert.ok(hit.shock>block.shock);assert.equal(block.torso,0);
  assert.equal(groundContactResponse({...contact,impacts:[]},def.contact+4,def.contact),null);
 }
 assert.equal(signatures.size,4);
});
test("CPU selection is affordable, deterministic, and avoids the two previous moves",()=>{
 const cpu={...f,matHistory:["standing_stomp","knee_drop"]};
 for(let i=0;i<100;i++){
  const command=groundCPU(m,cpu,p,opt,.1,i/100);
  const id=groundChoice(m,cpu,p,command,opt,true);
  assert.ok(["seated_kick","rolling_elbow"].includes(id));
 }
 assert.equal(groundCPU(m,cpu,p,opt,.99,.2),undefined);
 assert.equal(groundCPU(m,{...cpu,stamina:19},p,opt,.1,.2),undefined);
});
