// tests/local-combat-journey.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step,canCover} from "../src/simulation.js";
import {venues} from "../src/league.js";
import {rushRoute} from "../src/breakneck.js";
import {matChoice,actions as matActions} from "../src/mat-exchange.js";
import {simpleCombatInput,simpleCombatControlAdvice} from "../src/simple-combat-input.js";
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

for(const seat of [0,1])test("shown Throw and Senton go through real match commands in seat "+seat,()=>{
 const m=make(),f=m.players[seat],p=m.players[1-seat],v=venues.dome;
 const legal=(m,f,p,cmd)=>matChoice(m,f,p,cmd)==="senton"&&f.stamina>=matActions.senton.cost;
 const advice=aim=>simpleCombatControlAdvice(m,f,p,aim,v,canCover,legal);
 const advance=(cmd={})=>step(m,{[seat]:cmd,[1-seat]:quiet});
 const fire=raw=>{
   const cmd=simpleCombatInput(m,f,p,raw,v,rushRoute,canCover,legal);
   advance(cmd);
   return cmd;
 };
 Object.assign(f,{x:-.55,z:0,angle:Math.PI/2,mode:"ready",speed:0,vx:0,vz:0,stamina:100});
 Object.assign(p,{x:.55,z:0,angle:-Math.PI/2,mode:"ready",speed:0,vx:0,vz:0,stamina:100});
 fire({act:"grapple",pressId:1});
 assert.equal(f.mode,"grip");
 assert.deepEqual(advice({}),{grab:"Throw"});
 assert.equal(advice({guard:true}),null);
 assert.equal(fire({act:"grapple",pressId:2}).act,"throw");
 for(let i=0;i<100 && !m.events.some(e=>e.type==="throw"&&e.outcome==="hit");i++)advance();
 assert.ok(f.inputReceipts.some(r=>r.pressId===2&&r.status==="started"));
 assert.ok(m.events.some(e=>e.type==="throw"&&e.outcome==="hit"&&e.slot===seat));

 // New downed-opponent fixture isolates the ready-state option from the
 // previous throw's real recovery clock and target invulnerability.
 const mat=make(),top=mat.players[seat],bottom=mat.players[1-seat];
 Object.assign(top,{x:0,z:-1.35,angle:0,stamina:100});
 Object.assign(bottom,{mode:"down",age:30,duration:150,landed:true,x:0,z:.55,angle:0});
 const edge={act:"jump",run:true,pressId:3};
 assert.deepEqual(simpleCombatControlAdvice(mat,top,bottom,edge,v,canCover,legal),{jump:"Senton",queued:false});
 const cmd=simpleCombatInput(mat,top,bottom,edge,v,rushRoute,canCover,legal);
 step(mat,{[seat]:cmd,[1-seat]:quiet});
 assert.equal(top.action,"senton");
 assert.ok(top.inputReceipts.some(r=>r.pressId===3&&r.status==="started"&&r.move==="senton"));
 for(let i=0;i<70&&!mat.events.some(e=>e.move==="senton"&&e.outcome==="hit");i++)
   step(mat,{[seat]:quiet,[1-seat]:quiet});
 assert.ok(mat.events.some(e=>e.move==="senton"&&e.outcome==="hit"&&e.attacker===seat));
});

for(const seat of [0,1])for(const cancel of [false,true])test(
 "Run + Jump after a confirmed knockdown "+(cancel?"cancels with Guard":"queues and lands once")+" in seat "+seat,()=>{
  const m=make(),f=m.players[seat],p=m.players[1-seat],v=venues.dome;
  Object.assign(f,{x:-.50,z:0,angle:Math.PI/2,stamina:100});
  Object.assign(p,{x:.50,z:0,angle:-Math.PI/2,stamina:45,poise:1,hp:60});
  const advance=(cmd={})=>step(m,{[seat]:cmd,[1-seat]:quiet});
  const legal=(m,f,p,cmd)=>matChoice(m,f,p,cmd)==="senton"&&f.stamina>=matActions.senton.cost;
  advance({act:"kick",pressId:1});
  for(let i=0;i<30&&p.mode!=="down";i++)advance();
  assert.equal(f.mode,"attack");
  assert.equal(p.age,0);
  assert.equal(p.mode,"down");
  const edge={act:"jump",run:true,pressId:2};
  const advise=(input=edge,actor=f,target=p)=>simpleCombatControlAdvice(m,actor,target,input,v,canCover,legal);
  assert.deepEqual(advise(),{jump:"Senton",queued:true});
  assert.equal(advise({...edge,guard:true}),null);
  assert.equal(advise({...edge,x:1}),null);
  assert.equal(advise(edge,{...f,stamina:5}),null);
  assert.equal(advise(edge,{...f,target:seat}),null);
  assert.equal(advise(edge,f,{...p,outside:!f.outside}),null);
  assert.equal(advise(edge,f,{...p,x:6,z:3}),null);
  const cmd=simpleCombatInput(m,f,p,edge,v,rushRoute,canCover,legal);
  advance(cmd);
  assert.equal(f.groundPress?.target,1-seat);
  assert.ok(f.inputReceipts.some(r=>r.pressId===2&&r.status==="queued"&&r.move==="senton"));
  if(cancel)advance({guard:true});
  for(let n=0;n<100;n++)advance();
  const matching=f.inputReceipts.filter(r=>r.pressId===2);
  assert.equal(matching.filter(r=>r.status==="started").length,cancel?0:1);
  assert.equal(matching.some(r=>r.status==="canceled"),cancel);
  assert.equal(m.events.filter(e=>e.move==="senton"&&e.outcome==="hit"&&e.attacker===seat).length,cancel?0:1);
 });
