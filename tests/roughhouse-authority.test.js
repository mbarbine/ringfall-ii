// tests/roughhouse-authority.test.js
// Direct calls use the same legal acquisition, recovery and press accounting as the primary pad.
import assert from "node:assert/strict";
import test from "node:test";
import {createMatch,step} from "../src/simulation.js";
import {moves,moveAt} from "../src/league.js";
import {cancelPresses} from "../src/command-queue.js";

const calls=[
  [{x:1,z:1},"falls_cutter"], [{z:-1},"eagle_suplex"],
  [{x:-1},"turntable_whirl"], [{x:-1,z:-1},"circuit_destroyer"],
  [{x:1},"tide_side_toss"], [{x:-1,z:1},"overpass_gutwrench"],
  [{z:1},"crater_spinebuster"], [{x:1,z:-1},"freight_press"],
];
const commands=(seat,input)=>({[seat]:input,[1-seat]:{}});
const terminal=(f,id)=>f.inputReceipts.filter(r=>r.pressId===id &&
  ["started","rejected","canceled","expired"].includes(r.status));
const centre=m=>({x:(m.players[0].x+m.players[1].x)/2,z:(m.players[0].z+m.players[1].z)/2});

test("Kung and Smack retain their explicit categories, directional move, cost and dated press in either seat",()=>{
  const hands={
    kung:[[{z:-1},"crane_high_kick"],[{z:1},"vine_sweep_kick"],
      [{x:-1},"halo_crescent_kick"],[{x:1},"jade_side_kick"]],
    smack:[[{z:-1},"bamboo_high_slap"],[{z:1},"collar_high_slap"],
      [{x:-1},"windmill_high_slap"],[{x:1},"redline_high_slap"]],
  };
  for(const seat of [0,1])for(const [act,choices] of Object.entries(hands))for(const [direction,id] of choices) {
    const m=createMatch({rules:39,closeStart:true,seed:424}),f=m.players[seat],energy=f.stamina;
    step(m,commands(seat,{...direction,act,pressId:1}));
    assert.equal(f.mode,"attack");assert.equal(f.action,id);
    assert.equal(f.strikeKey,act==="smack"?"P":"K");
    assert.ok(Math.abs(energy-f.stamina-moveAt(id,39).staminaCost)<1e-9);
    assert.equal(f.actionStart,1);assert.equal(f.actionStartedAt,1);assert.equal(f.actionPressId,1);
    assert.deepEqual(terminal(f,1).map(r=>[r.act,r.status,r.move]),[[act,"started",id]]);
    assert.equal(f.actionTransitions.at(-1).actionStart,1);
  }
});

test("all eight Slam directions pay for a real contested acquisition and one release in either seat",()=>{
  for(const seat of [0,1])for(const [direction,id] of calls) {
    const m=createMatch({rules:39,closeStart:true,seed:424}),f=m.players[seat],p=m.players[1-seat],energy=f.stamina;
    step(m,commands(seat,{...direction,act:"slam",pressId:1}));
    assert.equal(f.mode,"grip");assert.equal(p.mode,"held");assert.equal(f.stamina,energy-10);
    assert.equal(f.commit.act,"slam");assert.equal(f.gripReadyAt,24);
    assert.equal(terminal(f,1).length,0);
    while(m.tick<23) {
      step(m,[{},{}]);
      assert.equal(f.mode,"grip");assert.equal(p.hp,100);
    }
    const before=f.stamina;
    step(m,[{},{}]);
    assert.equal(f.mode,"throw");assert.equal(f.action,id);
    assert.ok(Math.abs(before-f.stamina-moves[id].staminaCost)<1e-9);
    assert.equal(f.actionPressId,1);
    for(let n=0;n<125;n++)step(m,[{},{}]);
    const impacts=m.events.filter(e=>e.type==="throw");
    assert.equal(impacts.length,1);assert.equal(impacts[0].move,id);
    assert.ok(p.hp<100);assert.equal(f.throws,1);
    assert.deepEqual(terminal(f,1).map(r=>[r.act,r.status]),[["slam","started"]]);
  }
});

test("direct acquisition calls enter the same symmetric grip contest as Grab",()=>{
  for(const acts of [["slam","slam"],["drag","slam"],["slam","grapple"],["grapple","drag"]]) {
    const m=createMatch({rules:39,closeStart:true,ids:["chad","chad"]});
    step(m,acts.map((act,i)=>({act,pressId:1,...(act!=="grapple"?{guard:true,run:true}:{})})));
    assert.ok(m.players.every(f=>f.mode==="stun"));
    assert.equal(m.players[0].stamina,m.players[1].stamina);
    assert.equal(m.events.filter(e=>e.type==="grip-contest").length,1);
    for(const [i,f] of m.players.entries())
      assert.deepEqual(terminal(f,1).map(r=>[r.act,r.status,r.reason]),[[acts[i],"started","contested"]]);
  }
});

test("a Slam reservation can be reversed, neutralized or refused for stamina without a hidden release",()=>{
  for(const seat of [0,1])for(const outcome of ["reversed","neutral","stamina"]) {
    const m=createMatch({rules:39,closeStart:true,seed:424}),f=m.players[seat],p=m.players[1-seat];
    if(outcome==="stamina")f.stamina=10+moves.eagle_suplex.staminaCost-1;
    step(m,commands(seat,{act:"slam",z:-1,pressId:1}));
    for(let n=0;n<9;n++)step(m,[{},{}]);
    if(outcome==="reversed")step(m,commands(1-seat,{act:"grapple",guard:true,pressId:1}));
    if(outcome==="neutral")step(m,commands(seat,{neutral:true}));
    for(let n=0;n<90;n++)step(m,[{},{}]);
    assert.equal(f.throws,0);assert.equal(p.hp,100);
    assert.equal(m.events.some(e=>e.type==="throw"),false);
    const rows=terminal(f,1);
    assert.equal(rows.length,1);
    assert.equal(rows[0].status,outcome==="stamina"?"rejected":"canceled");
    if(outcome==="stamina")assert.equal(rows[0].reason,"stamina");
  }
});

test("Drag amends an existing grip without restarting its clock, and steering remains bounded",()=>{
  for(const seat of [0,1]) {
    const m=createMatch({rules:39,closeStart:true,seed:424}),f=m.players[seat];
    step(m,commands(seat,{act:"grapple",pressId:1}));
    for(let n=0;n<12;n++)step(m,[{},{}]);
    const before={age:f.age,instance:f.actionInstance,start:f.actionStartedAt};
    step(m,commands(seat,{act:"drag",x:1,z:1,pressId:2}));
    assert.equal(f.age,before.age+1);assert.equal(f.actionInstance,before.instance);
    assert.equal(f.actionStartedAt,before.start);
    const amendment=f.actionTransitions.at(-1);
    assert.equal(amendment.tick,m.tick);assert.equal(amendment.actionStartedAt,before.start);
    assert.deepEqual(amendment.haul,{start:m.tick,x:1,z:1});
    const start=centre(m);let prior=start,maxStep=0;
    for(let n=0;n<20;n++) {
      step(m,[{},{}]);const now=centre(m);
      maxStep=Math.max(maxStep,Math.hypot(now.x-prior.x,now.z-prior.z));prior=now;
      assert.ok(m.players.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.z)));
    }
    assert.ok(Math.hypot(prior.x-start.x,prior.z-start.z)>.7);
    assert.ok(maxStep<=.043+1e-9);
    assert.deepEqual(terminal(f,2).map(r=>[r.act,r.status]),[["drag","started"]]);
    const expires=amendment.haul.start+39;
    while(m.tick<expires)step(m,[{},{}]);
    assert.equal(f.haul,undefined);
    assert.equal(f.actionTransitions.at(-1).tick,expires);
    assert.equal(f.actionTransitions.at(-1).haul,undefined);
    assert.equal(f.actionStartedAt,before.start);
  }
});

test("Guard, explicit neutral, ownership and an inside strike all stop an active Drag safely",()=>{
  for(const stop of ["guard","neutral","ownership","punch"]) {
    const m=createMatch({rules:39,closeStart:true}),f=m.players[0];
    step(m,[{act:"drag",x:1,pressId:1},{}]);
    for(let n=0;n<12;n++)step(m,[{},{}]);
    const stopAt=m.tick+(stop==="ownership"?0:1);
    if(stop==="ownership")cancelPresses(f,m.tick,"ownership");
    step(m,[stop==="guard"?{guard:true}:stop==="neutral"?{neutral:true}:
      stop==="punch"?{act:"punch",pressId:2}:{},{}]);
    assert.equal(f.haul,undefined);
    assert.equal(f.actionTransitions.at(-1).tick,stopAt);
    assert.equal(f.actionTransitions.at(-1).haul,undefined);
    const before=centre(m);
    for(let n=0;n<5;n++)step(m,[{},{}]);
    assert.ok(Math.hypot(centre(m).x-before.x,centre(m).z-before.z)<1e-9);
    if(stop==="punch")assert.equal(terminal(f,2)[0].move,"short_hook");
    assert.equal(terminal(f,1).length,1);
  }
});

test("direct strikes share the ten-press recovery FIFO and close overflow exactly once",()=>{
  const m=createMatch({rules:39,closeStart:true}),f=m.players[0],receipts=new Map();
  // A bounded recovery fixture isolates the ingress window; every subsequent
  // release, collision, block and receipt uses the real fixed-step authority.
  Object.assign(f,{mode:"stun",age:0,duration:16});
  for(let t=0;t<310;t++) {
    const act=t%2?"smack":"kung",cmd=t<11?{act,z:act==="kung"?-1:1,pressId:t+1}:{};
    step(m,[cmd,{guard:true}]);
    for(const row of f.inputReceipts)receipts.set(row.seq,row);
    assert.ok(f.pendingPresses.length<=10);assert.ok(f.inputReceipts.length<=16);
    if(t===9)assert.equal(f.pendingPresses.length,10);
  }
  const closed=id=>[...receipts.values()].filter(r=>r.pressId===id &&
    ["started","rejected","canceled","expired"].includes(r.status));
  for(let id=1;id<=10;id++) {
    const row=closed(id);assert.equal(row.length,1);assert.equal(row[0].status,"started");
    assert.equal(row[0].act,id%2?"kung":"smack");
  }
  assert.deepEqual(closed(11).map(r=>[r.status,r.reason]),[["rejected","queue-full"]]);
  assert.equal(f.chain+f.kicks,10);assert.equal(f.pendingPresses.length,0);
});
