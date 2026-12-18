import {test} from "node:test";
import assert from "node:assert/strict";
import {qualityCases} from "../tools/fight-lab-quality.mjs";
import {cadenceSplits} from "../tools/fight-lab-cadence.mjs";
import {reciprocalCases,localizeRepeats,qualifyReciprocal} from "../tools/fight-lab-reciprocal.mjs";

const fixture=({strategy="classic",...row},repeat=2)=>({...row,strategy,firstSeconds:2,quiet:8,
  distinct:10,changes:12,repeats:1,hits:[12,12],ledger:{repeatFamily:repeat,longest:3},
  issues:[],opening:["jab"],finish:"Pinfall",winner:row.ids[0]});

test("the new holdout seeds were not in either old phase and both seats are tested",()=>{
  const rows=qualityCases(),old=cadenceSplits(rows),{first,reversed}=reciprocalCases(rows);
  const oldSeeds=new Set([...old.development,...old.holdout].map(row=>row.seed));
  assert.equal(first.length,20);
  assert.equal(first.some(row=>oldSeeds.has(row.seed)),false);
  assert.deepEqual(reversed,first.map(row=>({...row,ids:row.ids.toReversed()})));
});

test("reciprocal localization ranks measured regressions, without losing denominators",()=>{
  const base=qualityCases().slice(0,2).map(row=>fixture({...row,rules:39}));
  const adjusted=base.map((row,i)=>fixture(row,i===0?4:1));
  const result=localizeRepeats(base,adjusted);
  assert.equal(result.regressed,1);
  assert.equal(result.improved,1);
  assert.equal(result.worst[0].seed,base[0].seed);
  assert.equal(result.worst[0].candidateOpportunities,22);
  assert.equal(result.venues[0].baselineOpportunities,44);
});

test("a win in original seat order cannot conceal a mirrored regression",()=>{
  const rows=qualityCases().slice(0,2),setup=reciprocalCases(rows);
  const seen=new Set(setup.reversed.map(x=>x.ids.join("/")));
  const measure=o=>fixture(o,o.strategy==="cadence-local"?(seen.has(o.ids.join("/"))?3:1):2);
  const result=qualifyReciprocal(measure,39,rows);
  assert.equal(result.gates.quality,true);
  assert.equal(result.gates.fairness,true);
  assert.equal(result.gates.improvement,false);
  assert.equal(result.passed,false);
  assert.equal(result.canPublish,false);
});

test("the local probe only penalizes a fresh landed same-seat, same-kind zone",async()=>{
  const {activateCadenceProbe,cadenceProbe}=await import("../src/tactical-probe.js");
  const {currentRules}=await import("../src/league.js");
  const m={version:currentRules,tick:0,options:{mode:"singles"},players:[{slot:0},{slot:1}],events:[]};
  const f=m.players[0];
  assert.equal(cadenceProbe(m,f),null);
  activateCadenceProbe(m,"cadence-local");
  m.events.push({t:10,attacker:0,move:"rail_cross",type:"punch",outcome:"hit"},
    {t:30,attacker:0,move:"shovel_hook",type:"punch",outcome:"miss"});
  m.tick=370;
  const p=cadenceProbe(m,f);
  assert.equal(p.penalty("punch","head"),.92);
  assert.equal(p.penalty("punch","body"),0);
  assert.equal(p.penalty("kick","head"),0);
  assert.equal(p.closeGap,false);
  assert.equal(p.kickBias,0);
  assert.equal(cadenceProbe(m,m.players[1]),null);
  m.tick++;
  assert.equal(cadenceProbe(m,f),null);
});
