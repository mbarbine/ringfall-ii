import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step} from "../src/simulation.js";
import {createMatDefense,matDefenseCue,matDefensePartner,observeMatDefense,matDefenseLesson} from "../src/mat-defense-clinic.js";

function practice(){
 const m=createMatch({rules:39,mode:"training",drill:matDefenseLesson.drill,ids:["chad","dale"],venue:"dome",seed:17,closeStart:true});
 const g=createMatDefense(m),[top,defender]=m.players;
 let serial=0;
 const tick=(act=null,guard=false)=>{
  const player=act?{act,guard,x:act==="dodge"?1:0,pressId:++serial}:{guard};
  step(m,{0:matDefensePartner(g,m),[matDefenseLesson.seat]:player});
  const before=JSON.stringify(m);
  observeMatDefense(g,m);
  assert.equal(JSON.stringify(m),before,"coaching does not write match state");
 };
 const wait=(condition,guard=false)=>{
  for(let i=0;i<370&&!condition();i++)tick(null,guard);
  assert.ok(condition(),"the fixture reached its actual move checkpoint");
 };
 const roll=()=>{
  wait(()=>defender.mode==="grounded"&&defender.age===8);
  tick("dodge");wait(()=>g.stage===1);
 };
 return {m,g,top,defender,tick,wait,roll};
}

test("the actual defender rolls, blocks, bridges and stands before the clinic is complete",()=>{
 const {m,g,top,defender,tick,wait,roll}=practice();
 assert.equal(matDefenseLesson.seat,1);
 roll();
 assert.ok(m.events.some(e=>e.mat&&e.move==="elbow_drop"&&e.outcome==="evade"&&e.defender===1));
 wait(()=>g.stage===2,true);
 assert.ok(m.events.some(e=>e.mat&&e.move==="mount"&&e.outcome==="block"&&e.defender===1));
 tick("grapple",true);
 assert.equal(g.stage,3);
 assert.equal(matDefenseCue(g).complete,false);
 wait(()=>g.stage===4,true);
 assert.equal(defender.mode,"ready");
 assert.equal(top.mode,"stun");
 assert.ok(m.events.some(e=>e.type==="reversal"&&e.move==="bridge_escape"&&e.slot===1));
 assert.equal(matDefenseCue(g).complete,true);
});

test("a missed bridge window brings back the mount drill rather than awarding credit",()=>{
 const {m,g,tick,wait,roll}=practice();
 roll();wait(()=>g.stage===2,true);
 wait(()=>g.stage===1,true);
 assert.equal(matDefenseCue(g).complete,false);
 wait(()=>g.stage===2,true);
 tick("grapple",true);wait(()=>g.stage===4,true);
 assert.equal(m.events.filter(e=>e.type==="reversal"&&e.move==="bridge_escape"&&e.slot===1).length,1);
});

test("blocking the elbow drop is not counted as a roll",()=>{
 const {m,g,tick,wait}=practice();
 wait(()=>m.events.some(e=>e.outcome==="block"&&e.move==="elbow_drop"),true);
 assert.equal(g.stage,0);
 tick();
 assert.equal(g.stage,0);
});
