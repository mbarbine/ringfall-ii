// tests/strike-fall-authority.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step,enableOpenRulesExhibition,stepOpenRulesExhibition} from "../src/simulation.js";
import {moves,venues} from "../src/league.js";
import {hitBalance} from "../src/impact.js";

const make=venue=>createMatch({ids:["chad","dale"],seed:418001,venue,mode:"singles",closeStart:true});
function set(f,props){Object.assign(f,{mode:"ready",speed:0,vx:0,vz:0,stamina:100,poise:100,hp:100},props);}
test("catalog low kicks keep fresh fighters standing and collapse severely worn support",()=>{
 const m=make("dome"),[a,b]=m.players;
 set(a,{x:0,z:1,angle:Math.PI,action:"low_kick",strikeKey:"K",kicks:1});
 set(b,{x:0,z:0,angle:0});
 assert.equal(hitBalance(a,b,moves.low_kick,100,39,true).fall,false);
 b.poise=1;b.legHit={side:-1,t:99,load:.99};
 assert.equal(hitBalance(a,b,moves.low_kick,100,39,true).fall,true);
 assert.equal(b.reaction.collapse.direction,"forward");
 const historical={...b,poise:1,reaction:null};
 hitBalance(a,historical,moves.low_kick,100,38,true);
 assert.equal(historical.reaction.collapse,undefined);
});
for(const venue of Object.keys(venues))for(const seat of [0,1])test("actual kick outcome, local-only isolation and deterministic replay: "+venue+" seat "+seat,()=>{
 function run(local){
  const m=make(venue);if(local)enableOpenRulesExhibition(m);
  const f=m.players[seat],p=m.players[1-seat],advance=local?stepOpenRulesExhibition:step;
  set(f,{x:0,z:-.55,angle:0});set(p,{x:0,z:.55,angle:Math.PI});
  const input={act:"kick",x:0,z:1,pressId:1};
  advance(m,{[seat]:input,[1-seat]:{}});
  for(let i=0;i<60&&!m.events.some(e=>e.attacker===seat&&typeof e.outcome==="string");i++)advance(m,{0:{},1:{}});
  assert.ok(f.inputReceipts.some(e=>e.pressId===1&&e.status==="started"));
  const e=m.events.find(e=>e.attacker===seat&&typeof e.outcome==="string");
  assert.ok(e,"must resolve actual contact");
  assert.equal(e.outcome,"hit");
  if(local){assert.ok(e.collapse);assert.notEqual(e.collapse.kind,"fall");}
  else assert.equal(e.collapse,undefined);
  return {e,hp:p.hp,poise:p.poise,mode:p.mode,receipts:f.inputReceipts};
 }
 assert.deepEqual(run(true),run(true));
 run(false);
});
test("block and out-of-range outcomes do not create collapse records",()=>{
 for(const guard of [true,false]){
  const m=make("dome");enableOpenRulesExhibition(m);
  const [a,b]=m.players;
  set(a,{x:0,z:-.55,angle:0});set(b,{x:0,z:guard?.55:3,angle:Math.PI});
  stepOpenRulesExhibition(m,{0:{act:"kick",x:0,z:1,pressId:1},1:{guard}});
  for(let i=0;i<60;i++)stepOpenRulesExhibition(m,{0:{},1:{guard}});
  const events=m.events.filter(e=>e.attacker===0&&typeof e.outcome==="string");
  assert.ok(events.length);
  assert.ok(events.every(e=>e.outcome!=="hit"&&!e.collapse));
 }
});
