import test from "node:test";
import assert from "node:assert/strict";
import {createCounterClinic,counterClinicPartner,counterClinicCue,observeCounterClinic,counterWindow} from "../src/counter-clinic.js";

function fixture(){
  const match={players:[{x:0,z:0,mode:"ready"},{x:1,z:0,mode:"ready"}],
    tick:32,phase:"live",serial:0,events:[]};
  const guide=createCounterClinic(match);
  const add=(event,t)=>{match.tick=t;match.events.push({n:++match.serial,t,...event});return observeCounterClinic(guide,match);};
  return {match,guide,add};
}
const block={attacker:1,defender:0,outcome:"block",type:"punch"};
const hit=type=>({attacker:0,defender:1,outcome:"hit",type});

test("alternating counters need the correct fresh guard and actual contact",()=>{
  const {match,guide,add}=fixture();
  assert.equal(counterClinicCue(guide).complete,false);
  assert.equal(add(hit("punch"),40),false);
  assert.equal(add({...block,brokenGuard:true},45),false);
  assert.equal(add(block,47),true);
  assert.match(counterClinicCue(guide).label,/land Punch/);
  assert.equal(add(hit("kick"),50),false);
  assert.equal(add(hit("punch"),52),true);
  assert.match(counterClinicCue(guide).label,/Round 2\/2/);
  assert.equal(guide.blockAt,null);
  assert.equal(add(hit("kick"),56),false);
  assert.equal(add(block,117),true);
  assert.equal(add({...hit("kick"),outcome:"block"},118),false);
  assert.equal(add(hit("kick"),120),true);
  assert.equal(counterClinicCue(guide).complete,true);
  assert.deepEqual(counterClinicPartner(guide,match),{});
});

test("an expired counter returns to Guard without silently giving credit",()=>{
  const {match,guide,add}=fixture();
  assert.equal(add(block,35),true);
  assert.deepEqual(counterClinicPartner(guide,match),{},"the opening is not interrupted by another scripted attack");
  assert.equal(add(hit("punch"),35+counterWindow+1),true);
  assert.equal(guide.round,0);
  assert.equal(guide.blockAt,null);
  assert.match(counterClinicCue(guide).label,/Hold Guard/);
});

test("clinic observes but never modifies the current match; the opposing move is an ordinary input",()=>{
  const {match,guide}=fixture();
  const before=structuredClone(match);
  assert.deepEqual(counterClinicPartner(guide,match),{act:"punch"});
  assert.deepEqual(counterClinicPartner(guide,match),{}, "suppress duplicate scripted presses");
  observeCounterClinic(guide,match);
  assert.deepEqual(match,before);
});
