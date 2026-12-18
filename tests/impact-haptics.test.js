import test from "node:test";
import assert from "node:assert/strict";
import {chooseImpactHaptic,impactPulse} from "../src/impact-haptics.js";

const strike={type:"punch",outcome:"hit",t:100,attacker:0,defender:1,impulse:.9};
test("Punch, Kick, guard, parry, reversal and mat have distinct controller feels",()=>{
  const poses=[strike,{...strike,type:"kick"},{...strike,outcome:"block"},
    {...strike,type:"parry",outcome:"block"},{...strike,type:"reversal",outcome:undefined},{...strike,mat:true}];
  const pulses=poses.map(impactPulse);
  assert.deepEqual(pulses.map(p=>p.kind),["punch","kick","guard","parry","reversal","ground"]);
  assert.equal(new Set(pulses.map(p=>JSON.stringify(p.parameters))).size,6);
  assert.ok(pulses[1].parameters.duration>pulses[0].parameters.duration);
  assert.ok(pulses[3].parameters.weakMagnitude>pulses[2].parameters.weakMagnitude);
  assert.ok(pulses[2].parameters.strongMagnitude<pulses[0].parameters.strongMagnitude);
});
test("the latest local batch yields one ranked cue in either seat, not stale or unrelated vibrations",()=>{
  const unrelated={type:"signature",t:100,slot:2,target:3,slamPower:1.7};
  const land={...strike,type:"throw",t:101,slamPower:1.3};
  const parry={...strike,type:"parry",outcome:"block",t:102};
  const future={...land,t:108,slamPower:2};
  const old={...land,t:90,slamPower:2};
  assert.equal(chooseImpactHaptic([old,unrelated,strike,land,parry,future],0,104),land);
  assert.equal(chooseImpactHaptic([old,unrelated,strike,parry,future],1,104),parry);
  assert.equal(chooseImpactHaptic([unrelated,old,future],0,104),null);
  assert.equal(chooseImpactHaptic([strike],0,106),strike);
  assert.equal(chooseImpactHaptic([strike],0,107),null);
});
test("misses cannot vibrate and all motor parameters remain bounded",()=>{
  for(const outcome of ["miss","evade","short","whiff"])
    assert.equal(impactPulse({...strike,type:"throw",outcome,slamPower:1.8}),null);
  assert.equal(impactPulse({type:"release"}),null);
  for(const slamPower of [-9,0,1.5,1e9,NaN,Infinity]){
    const {parameters:p}=impactPulse({...strike,type:"signature",slamPower,impulse:Infinity});
    assert.equal(p.startDelay,0);assert.ok(p.duration<=168);
    for(const key of ["weakMagnitude","strongMagnitude"])assert.ok(p[key]>=0&&p[key]<=1);
  }
});
