import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step} from "../src/simulation.js";
import {createMatDefense,matDefenseCue,matDefensePartner,observeMatDefense,matDefenseLesson} from "../src/mat-defense-clinic.js";
import {actions} from "../src/mat-exchange.js";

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

test("the live coach retires Roll away before contact and does not promise defense during impact",()=>{
 const {m,g,defender,tick,wait}=practice(),contact=actions.elbow_drop.contact;
 wait(()=>defender.mode==="grounded"&&defender.age===8);
 assert.match(matDefenseCue(g,m).label,/Tap Roll away now/);
 assert.equal(matDefenseCue(g,m).goal,"Goal 1/3 · Evade a drop.");
 wait(()=>defender.age===contact-6);
 assert.match(matDefenseCue(g,m).label,/Hold Block · Too late to roll clear/);
 assert.match(matDefenseCue(g,m,true).label,/Keep holding Block/);
 wait(()=>defender.age===contact);
 const before=JSON.stringify(m);
 assert.equal(matDefenseCue(g,m).label,"1/3 · Impact committed · Wait for recovery.");
 assert.equal(matDefenseCue(g,m).goal,"Goal 1/3 · Evade a drop.","the persistent banner states the goal, not a stale input instruction");
 assert.equal(JSON.stringify(m),before,"cue is presentation only");
 tick();
 assert.equal(g.stage,0,"an undefended impact does not complete the lesson");
 assert.doesNotMatch(matDefenseCue(g,m).label,/Tap Roll away/);
});

test("an already accepted roll waits for its outcome without inviting a second press",()=>{
 const {m,g,defender,tick,wait}=practice();
 wait(()=>defender.mode==="grounded"&&defender.age===8);
 tick("dodge");
 assert.equal(matDefenseCue(g,m).label,"1/3 · Rolling clear · Wait for recovery.");
 assert.equal(g.stage,0,"credit waits for the actual evade event");
 wait(()=>g.stage===1);
 assert.equal(defender.mode,"grounded","the outcome arrives before the visible floor recovery ends");
 assert.ok(defender.matPlay.evade);
 wait(()=>{
  if(defender.mode!=="grounded")return true;
  const before=JSON.stringify(m);
  assert.equal(matDefenseCue(g,m).label,"2/3 · Rolling clear · Wait for recovery.");
  assert.equal(JSON.stringify(m),before,"post-outcome recovery wording is presentation only");
  return false;
 });
 assert.match(matDefenseCue(g,m).label,/2\/3 · Hold Block/);
});

test("the coach describes exhausted defense and preserves the block goal until its actual window closes",()=>{
 const {m,g,defender,wait,roll}=practice();
 roll();
 wait(()=>defender.mode==="grounded"&&defender.matPlay?.id==="mount"&&defender.age===8);
 assert.match(matDefenseCue(g,m).label,/Hold Block/);
 const spent={...m,players:m.players.map(p=>p.slot===defender.slot?{...p,stamina:3}:p)};
 assert.match(matDefenseCue(g,spent).label,/Too tired/);
 wait(()=>defender.age===actions.mount.contact);
 assert.equal(g.stage,1);
 assert.equal(matDefenseCue(g,m).label,"2/3 · Impact committed · Wait for recovery.");
});
