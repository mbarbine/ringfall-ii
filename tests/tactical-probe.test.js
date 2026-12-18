import {test} from "node:test";
import assert from "node:assert/strict";
import {createMatch,currentRules} from "../src/simulation.js";
import {activateCadenceProbe,cadenceProbe} from "../src/tactical-probe.js";
import {contactZone} from "../src/impact.js";

const make=(options={})=>createMatch({ids:["chad","dale"],venue:"dome",seed:84001,
  rules:currentRules,...options});
test("cadence is match-local, opt-in, and never enters options or cloned replay state",()=>{
  const match=make(),fresh=make();
  assert.equal(cadenceProbe(match,match.players[0]),null);
  activateCadenceProbe(match);
  assert.ok(cadenceProbe(match,match.players[0]));
  assert.deepEqual(match.options,fresh.options);
  assert.equal(cadenceProbe(fresh,fresh.players[0]),null);
  const clone=structuredClone(match);
  assert.equal(cadenceProbe(clone,clone.players[0]),null);
  assert.throws(()=>activateCadenceProbe(make({rules:currentRules-1})),/fresh/);
  assert.throws(()=>activateCadenceProbe(make({strategy:"variety"})),/fresh/);
  assert.throws(()=>activateCadenceProbe(make({mode:"training"})),/fresh/);
});
test("cadence weights actually landed same-seat contacts and presses only with room in the stamina budget",()=>{
  const m=make(),f=m.players[0],id="rail_cross",family=contactZone(id);
  activateCadenceProbe(m);
  m.tick=200;f.stamina=50;
  assert.equal(cadenceProbe(m,f).closeGap,true);
  m.events.push({t:55,outcome:"hit",move:id,attacker:0,type:"punch"},
    {t:71,outcome:"miss",move:id,attacker:0,type:"punch"},
    {t:90,outcome:"hit",move:id,attacker:1,type:"punch"});
  const p=cadenceProbe(m,f);
  assert.equal(p.closeGap,false);
  assert.equal(p.kickBias,.38);
  assert.equal(p.penalty("punch",family),2.75*.82);
  assert.equal(p.penalty("punch","leg"),0);
  m.tick=811;f.stamina=26;
  const stale=cadenceProbe(m,f);
  assert.equal(stale.closeGap,false);
  assert.equal(stale.kickBias,0);
  assert.equal(stale.penalty("punch",family),0);
});
