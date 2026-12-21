import test from "node:test";
import assert from "node:assert/strict";
import {canCover, cleanInput, createMatch, step} from "../src/simulation.js";
import {Input} from "../src/input.js";
import {directedKickCue} from "../src/directed-kick.js";
import {localCombatAdvice, localCombatCommand} from "../src/local-combat-context.js";
import {contactZone} from "../src/impact.js";
import {venues} from "../src/league.js";

const no=()=>false;
function match(slot,gap){
  const m=createMatch({mode:"singles",rules:39,venue:"dome",seed:17,closeStart:true,
    ids:["chad","dale"],directRoutes:"ring-v2"});
  for(const [i,x] of [[slot,-gap/2],[1-slot,gap/2]])
    Object.assign(m.players[i],{x,z:0,angle:i===slot?Math.PI/2:-Math.PI/2,stamina:100,vx:0,vz:0});
  return m;
}

function capture(t,f,z,device){
  const input=Object.assign(Object.create(Input.prototype),{
    held:new Set(),touches:new Map(),edges:[],active:()=>true,rules:()=>39,
    captureHistory:[],padButtons:[],guardTap:0,
  });
  const old=Object.getOwnPropertyDescriptor(navigator,"getGamepads");
  const pad={axes:[0,.62*z],buttons:[{pressed:false},{pressed:true}]};
  Object.defineProperty(navigator,"getGamepads",{configurable:true,value:()=>device==="pad"?[pad]:[]});
  t.after(()=>{
    if(old)Object.defineProperty(navigator,"getGamepads",old);
    else delete navigator.getGamepads;
  });
  if(device==="keyboard"){
    input.held.add(z<0?"ArrowUp":"ArrowDown");
    input.push("kick",performance.now());
    input.held.clear();
  }else{
    input.pollGamepad(true);
    pad.axes[1]=0;
    pad.buttons[1].pressed=false;
  }
  const edge=input.sample(f,39);
  assert.equal(Math.sign(edge.z),z);
  assert.equal(edge.act,"kick");
  assert.equal(input.captureHistory.filter(r=>r.act==="kick"&&r.status==="dispatched").length,1);
  return edge;
}

const cases={
  upper:[
    [.87,"lantern_axe_kick","hit"],[.88,"crane_high_kick","hit"],
    [1.27,"crane_high_kick","hit"],[1.28,"rio_roundhouse","hit"],
    [1.52,"freight_front_kick","hit"],[1.67,"freight_front_kick","short"],
    [1.68,"freight_front_kick","short"],[2.60,"rio_roundhouse","short"],
  ],
  lower:[
    [.87,"sparrow_low_kick","hit"],[.88,"vine_sweep_kick","hit"],
    [1.27,"vine_sweep_kick","hit"],[1.28,"rattle_calf_kick","hit"],
    [1.80,"rattle_calf_kick","hit"],[1.81,"rattle_calf_kick","short"],
    [1.82,"rattle_calf_kick","short"],[2.60,"rattle_calf_kick","short"],
  ],
};
for(const slot of [0,1])for(const device of ["keyboard","pad"])for(const [band,rows] of Object.entries(cases))
for(const [gap,id,outcome] of rows)test(`${device} seat ${slot+1} ${band} kick at ${gap}: ${outcome}`,t=>{
  const m=match(slot,gap),replay=match(slot,gap),f=m.players[slot],p=m.players[1-slot],z=band==="upper"?-1:1;
  const predicted=localCombatAdvice(m,f,p,{x:0,z},venues.dome,canCover,undefined,{},no).directedKick;
  const edge=localCombatCommand(m,f,p,capture(t,f,z,device),venues.dome,no,canCover);
  assert.equal(edge.aimKick,true);
  const cmd=cleanInput(JSON.parse(JSON.stringify(edge)),39);
  const packet={[slot]:cmd,[1-slot]:{}}, empty={[slot]:{},[1-slot]:{}};
  const hp=p.hp;
  step(m,packet);step(replay,JSON.parse(JSON.stringify(packet)));
  assert.equal(f.action,id);
  assert.ok((band==="upper"?["head","body"]:["leg"]).includes(contactZone(id)));
  for(let i=0;i<90;i++){
    step(m,empty);step(replay,empty);
    if(m.events.some(e=>e.attacker===slot&&e.move===id&&e.outcome))break;
  }
  const receipts=f.inputReceipts.filter(r=>r.pressId===edge.pressId&&r.status==="started");
  assert.equal(receipts.length,1);
  assert.equal(receipts[0].move,id);
  const [event,...duplicates]=m.events.filter(e=>e.attacker===slot&&e.move===id&&e.outcome);
  assert.equal(duplicates.length,0);
  assert.equal(event?.outcome,outcome);
  if(outcome==="short")assert.equal(p.hp,hp);
  else assert.ok(p.hp<hp);
  assert.deepEqual(replay,m);
  if(band==="upper"&&gap===1.52)assert.notEqual(predicted.id,id);
  if(outcome==="short"&&(gap===1.67||gap===1.81))assert.equal(predicted.inReach,true);
  assert.match(directedKickCue(predicted),band==="upper"?/High kick/:/Low kick/);
});

test("kick coach describes the band and resource/range hints, never a guaranteed animation",()=>{
  assert.equal(directedKickCue({band:"upper",id:"rio_roundhouse",inReach:true}),"Up + Kick · High kick");
  assert.equal(directedKickCue({band:"lower",id:"rattle_calf_kick",inReach:false}),"Down + Kick · Low kick · Step closer");
  assert.equal(directedKickCue({band:"upper",required:9}),"Up + Kick · High kick · Not enough stamina");
  assert.equal(directedKickCue(null),null);
});
