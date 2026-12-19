import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step} from "../src/simulation.js";
import {recipesFor} from "../src/impact.js";
import {moves} from "../src/league.js";
import {inStride} from "../src/running.js";
import {playableComboRoutes} from "../src/combo-routes.js";
import {nextCombo} from "../src/call-pad.js";

const menu=(m,f,p)=>nextCombo(m,f,p,recipesFor(m.version));
const fixture=()=>{
 const m={version:39,tick:40};
 const f={mode:"ready",stamina:100,outside:false,combo:{code:"K",target:1,until:80}};
 const p={slot:1,mode:"stun",outside:false};
 return {m,f,p};
};

test("a confirmed opening offers one shortest affordable recipe per next button",()=>{
 const {m,f,p}=fixture();
 assert.deepEqual(menu(m,f,p).choices.map(x=>x.code),["KKP","KPK"]);
 assert.match(menu(m,f,p).cue,/CHOP AND CROSS.+CYCLONE COMBO/);
 assert.deepEqual(menu(m,{...f,stamina:9},p).choices.map(x=>x.code),["KKP","KPPP"]);
 assert.equal(menu(m,{...f,stamina:6},p),undefined);
 const {choices}=playableComboRoutes(m,f,p,{KPP:{name:"Unknown",move:"broken-id"},KPK:{name:"Reachable",move:"front_kick"}},moves,inStride);
 assert.deepEqual(choices.map(x=>x.code),["KPK"]);
});

test("no combo guidance for an old, buffered, unconfirmed, cross-floor or defeated target",()=>{
 const {m,f,p}=fixture();
 for(const [match,actor,target] of [
  [{...m,tick:81},f,p],
  [m,{...f,buffer:{act:"kick"}},p],
  [m,{...f,pendingPresses:[{act:"kick"}]},p],
  [m,{...f,guard:true},p],
  [m,{...f,mode:"attack",confirmed:false},p],
  [m,f,{...p,slot:2}],
  [m,f,{...p,outside:true}],
  [m,f,{...p,eliminated:true}],
  [m,f,{...p,mode:"down"}],
  [m,{...f,combo:{...f.combo,code:"KKP"}},p],
 ])assert.equal(menu(match,actor,target),undefined);
 assert.ok(menu({...m,tick:80},f,p),"matches the inclusive authority deadline");
});

for(const seat of [0,1])for(const code of ["KKP","KPK"])test("displayed "+code+" actually lands in seat "+seat,()=>{
 const m=createMatch({ids:["chad","dale"],seed:418001,venue:"dome",mode:"singles",closeStart:true});
 const f=m.players[seat],p=m.players[1-seat];
 Object.assign(f,{x:-.60,z:0,angle:Math.PI/2,stamina:100});
 Object.assign(p,{x:.60,z:0,angle:-Math.PI/2,stamina:100});
 const tick=(key,pressId)=>step(m,{[seat]:key?{act:key==="K"?"kick":"punch",pressId}:{},[1-seat]:{}});
 for(let i=0;i<code.length;i++){
   if(i>0)assert.ok(menu(m,f,p)?.choices.some(x=>x.next===code[i]));
   tick(code[i],i+1);
   const prefix=code.slice(0,i+1);
   for(let n=0;n<55&&f.combo?.code!==prefix;n++)tick();
   assert.equal(f.combo?.code,prefix);
   assert.ok(f.inputReceipts.some(r=>r.pressId===i+1&&r.status==="started"));
 }
 const finisher=recipesFor(m.version)[code];
 assert.ok(m.events.some(e=>e.type==="combo"&&e.slot===seat&&e.label===finisher.name));
 assert.ok(m.events.some(e=>e.move===finisher.move&&e.outcome==="hit"&&e.attacker===seat));
 assert.equal(menu(m,f,p),undefined);
});
