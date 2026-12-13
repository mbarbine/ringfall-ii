// tests/command-input.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createMatch,step} from "../src/simulation.js";
import {Input} from "../src/input.js";
import {enqueuePress,pressLimit} from "../src/command-queue.js";
import {roster,moves} from "../src/league.js";
import {standingStrike} from "../src/movebook.js";

function pair(range=1.1,rules=21) {
  const m=createMatch({rules,mode:"training",drill:"timing"});
  m.players[0].x=-range/2;m.players[1].x=range/2;
  return m;
}
const advance=(m,n,cmd={})=>{for(let i=0;i<n;i++)step(m,[i?{}:cmd,{}]);};

test("press queues preserve independent snapshots and bound a burst",()=>{
  const queue=[],cmd={act:"punch",x:-1,z:0,guard:true,run:false};
  assert.equal(enqueuePress(queue,cmd,1),true);
  Object.assign(cmd,{act:"kick",x:1,guard:false});
  assert.deepEqual(queue[0].command,{act:"punch",x:-1,z:0,guard:true,run:false});
  for(let i=1;i<pressLimit;i++)assert.equal(enqueuePress(queue,cmd,i+1),true);
  assert.equal(enqueuePress(queue,{act:"jump"},5),false);
  assert.equal(queue.length,pressLimit);
});

test("rules21 browser capture sends each press to the authority without local fighter gating",()=>{
  const input=Object.create(Input.prototype);
  Object.assign(input,{held:new Set(),touches:new Map(),edges:[],padButtons:[]});
  input.push("punch",performance.now(),{x:0,z:0,guard:false,run:false});
  input.push("kick",performance.now(),{x:1,z:0,guard:true,run:false});
  const fighter={mode:"attack",action:"jab",strikeKey:"P",age:0};
  assert.equal(input.sample(fighter,21).act,"punch");
  assert.deepEqual(input.sample(fighter,21),{act:"kick",x:1,z:0,guard:true,run:false});
});

test("a rapid punch then grab survives recovery instead of expiring four ticks early",()=>{
  for(const rules of [20,21]) {
    const m=pair(1.1,rules),f=m.players[0];
    advance(m,1,{act:"punch"});
    advance(m,4,{act:"grapple"});
    const entered=[];
    for(let i=0;i<55;i++) {
      step(m,[{},{}]);
      if(f.mode==="grip")entered.push(m.tick);
    }
    assert.equal(entered.length>0,rules===21);
    if(rules===21)assert.equal(f.inputFeedback.status,"started");
  }
});

test("a queued kick executes once after a whiff without replaying a whole burst",()=>{
  const m=pair(4),f=m.players[0],started=[];
  for(let i=0;i<120;i++) {
    step(m,[i===0?{act:"punch"}:i===1?{act:"kick"}:i===2?{act:"punch"}:{},{}]);
    if(f.mode==="attack" && f.age===0)started.push(f.strikeKey);
  }
  assert.deepEqual(started,["P","K"]);
  assert.equal(f.pendingPresses.length,0);
});

test("three rapid confirmed presses are committed in order and replay exactly",()=>{
  const m=pair(),copy=structuredClone(m),tape=[],started=[];
  for(let i=0;i<110;i++) {
    const cmd=i===0||i===1?{act:"punch"}:i===2?{act:"kick"}:{};
    tape.push(cmd);step(m,[cmd,{}]);
    const f=m.players[0];
    if(f.mode==="attack" && f.age===0)started.push(f.strikeKey);
  }
  for(const cmd of tape)step(copy,[cmd,{}]);
  assert.deepEqual(started,["P","P","K"]);
  assert.deepEqual(copy,m);
});

test("jump has a short recovery buffer and never emerges from a long stun",()=>{
  for(const remaining of [30,6]) {
    const m=pair(),f=m.players[0];
    Object.assign(f,{mode:"stun",age:0,duration:remaining});
    step(m,[{act:"jump"},{}]);
    assert.equal(f.inputFeedback.status,remaining===6?"queued":"rejected");
    let jumped=false;
    for(let i=0;i<70;i++){step(m,[{},{}]);jumped ||= f.mode==="jump";}
    assert.equal(jumped,remaining===6);
    if(jumped)assert.equal(f.inputFeedback.pressedAt,1);
  }
});

test("an unavailable startup jump reports busy, and interruption cancels pending offense",()=>{
  const jumping=pair(),f=jumping.players[0];
  advance(jumping,6,{act:"punch"});
  step(jumping,[{act:"jump"},{}]);
  assert.deepEqual([f.inputFeedback.status,f.inputFeedback.reason],["rejected","busy"]);
  for(let i=0;i<60;i++){step(jumping,[{},{}]);assert.notEqual(f.mode,"jump");}
  const hit=pair(),actor=hit.players[0];
  advance(hit,1,{act:"punch"});advance(hit,1,{act:"kick"});advance(hit,1,{act:"punch"});
  Object.assign(actor,{mode:"stun",age:0,duration:40});
  for(let i=0;i<70;i++){step(hit,[{},{}]);assert.notEqual(actor.mode,"attack");}
  assert.equal(actor.pendingPresses.length,0);assert.equal(actor.buffer,null);
});

test("guard cancels buffered offense while a new dodge retains its original timing",()=>{
  const m=pair(),f=m.players[0];
  advance(m,1,{act:"punch"});advance(m,1,{act:"kick"});advance(m,4);
  assert.ok(f.buffer);
  step(m,[{guard:true},{}]);
  assert.equal(f.buffer,null);assert.equal(f.pendingPresses.length,0);
  const ready=pair();step(ready,[{act:"dodge"},{}]);
  assert.equal(ready.players[0].mode,"dodge");assert.equal(ready.players[0].age,0);
  assert.equal(ready.players[0].duration,17);
});

test("neutral strikes use current context and recent moves instead of an invisible catalog counter",()=>{
  for(const key of ["punch","kick"]) {
    const m=pair(),f=m.players[0];
    f.chain=4;f.kicks=4;
    step(m,[{act:key},{}]);
    const first=f.action;
    assert.equal(moves[first].animationKey==="kick",key==="kick");
    assert.notEqual(first,"headbutt");
    const snapshot=structuredClone(m);
    for(const bout of [m,snapshot]) {
      const actor=bout.players[0];
      Object.assign(actor,{mode:"ready",age:0,combo:null,buffer:null,x:-.55,z:0,stamina:100});
      Object.assign(bout.players[1],{mode:"ready",x:.55,z:0});
      step(bout,[{act:key},{}]);
    }
    assert.notEqual(f.action,first,"recently used moves should lose a neutral tie-break");
    assert.equal(moves[f.action].animationKey==="kick",key==="kick");
    assert.deepEqual(snapshot,m);
  }
});

test("Punch cannot trigger a kick-ending legacy recipe in rules21",()=>{
  for(const prefix of ["KK","PKP","KPP","KKK"])for(const rules of [20,21]) {
    const m=pair(1.1,rules),f=m.players[0];
    f.combo={code:prefix,target:1,until:100};
    step(m,[{act:"punch"},{}]);
    assert.equal(moves[f.action].animationKey==="kick",rules===20,prefix);
  }
});

test("explicit cardinal directions and Guard still choose each roster's authored move",()=>{
  for(const fighter of roster)for(const guard of [false,true])for(const [x,z] of [[0,-1],[1,0],[0,1],[-1,0]])
    for(const act of ["punch","kick"]) {
      const m=createMatch({rules:21,ids:[fighter.id,"dale"]});
      m.players[0].x=0;m.players[1].x=1.1;
      const input={act,x,z,guard};
      step(m,[input,{}]);
      assert.equal(m.players[0].action,standingStrike(fighter.id,input));
    }
});

test("a stationary close kick does not select an acrobatic move with no runway",()=>{
  const m=createMatch({rules:21,ids:["justin","dale"]}),f=m.players[0];
  f.x=0;m.players[1].x=.8;
  step(m,[{act:"kick"},{}]);
  assert.equal(moves[f.action].animationKey,"kick");
  assert.doesNotMatch(f.action,/jump|fly|tornado|spin|bicycle/);
});

test("archived rules20 CPU bouts retain their complete pre-input-upgrade state",()=>{
  const archived=[[7,"5fa02b3fec7955058da1aaac166efa0bd13c16338b806dc7ba57b561a9cefc6e"],
    [23,"93d0f7a048066024fd06d04b52fb153804a3802083bea9e5b0d3624d94750f04"]];
  for(const [seed,hash] of archived) {
    const m=createMatch({rules:20,seed,venue:"backstage"});
    while(!m.result && m.tick<18000)step(m);
    assert.equal(createHash("sha256").update(JSON.stringify(m)).digest("hex"),hash);
  }
});
