// tests/adaptive-personality.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {personality,adaptiveProfile} from "../src/adaptive-personality.js";
import {roster} from "../src/league.js";
import {createMatch} from "../src/simulation.js";
import {activateCadenceProbe,cadenceProbe} from "../src/tactical-probe.js";
import {qualifyCadence} from "../tools/fight-lab-cadence.mjs";
import {qualityCases} from "../tools/fight-lab-quality.mjs";
const hit={t:295,attacker:0,type:"punch",move:"jab",outcome:"hit"};
const input={id:"nova",slot:0,tick:300,stamina:60,events:[{...hit,t:290},hit],read:{t:300,observations:18,shell:.9,rush:.2,retreat:.6},zoneOf:id=>id==="jab"?"head":"leg"};
test("eight profiles cover the roster and unknown identifiers fall back safely",()=>{
  assert.equal(new Set(roster.map(f=>personality(f.id).key)).size,8);
  assert.equal(personality("__proto__").key,"balanced");
});
test("bounded adaptive scoring responds to observed hits and guard, never future or other-seat outcomes",()=>{
  const a=adaptiveProfile(input),b=adaptiveProfile({...input,events:[...input.events,{...hit,t:301},{...hit,attacker:1}]});
  assert.ok(a.score("punch","head","jab")<a.score("kick","leg","boot"));
  assert.equal(a.score("punch","head","jab"),b.score("punch","head","jab"));
  assert.ok(a.grabBias>adaptiveProfile({...input,read:null}).grabBias);
  assert.equal(adaptiveProfile({...input,read:{...input.read,t:280}}).grabBias,adaptiveProfile({...input,read:null}).grabBias);
  assert.ok(adaptiveProfile({...input,stamina:0}).score("punch","head","jab")===0);
  for(let i=0;i<1000;i++){
    const score=adaptiveProfile({...input,tick:300+i,stamina:i%100}).score("punch","head","jab");
    assert.ok(Number.isFinite(score)&&score>=-1.4&&score<=.48);
  }
});
test("probe is match-local and cannot activate through standard options",()=>{
  const m=createMatch({ids:["nova","dale"]});
  assert.equal(cadenceProbe(m,m.players[0]),null);
  activateCadenceProbe(m,"personality");
  assert.equal(cadenceProbe(m,m.players[0]).personality,"technician");
  assert.equal(m.options.strategy,undefined);
  const other=createMatch({ids:["nova","dale"],strategy:"personality"});
  assert.equal(cadenceProbe(other,other.players[0]),null);
  m.tick=1;assert.throws(()=>activateCadenceProbe(m,"personality"));
});
test("personality evaluation uses development, fresh and reciprocal fixtures and cannot publish",()=>{
 const cases=qualityCases().slice(0,2);
 const measure=({strategy,...row})=>({...row,strategy,firstSeconds:2,quiet:5,distinct:6,changes:5,
   repeats:1,hits:[12,12],ledger:{repeatFamily:strategy==="personality"?1:4,longest:2},
   issues:[],opening:["jab"],finish:"Pinfall",winner:row.seed%2?row.ids[0]:row.ids[1]});
 const result=qualifyCadence(measure,39,cases,"personality");
 assert.equal(result.policy,"personality");assert.equal(result.passed,true);
 assert.equal(result.canPublish,false);assert.equal(result.simulatedBouts,12);
 assert.deepEqual(result,qualifyCadence(measure,39,cases,"personality"));
});
