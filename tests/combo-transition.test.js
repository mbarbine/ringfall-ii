// tests/combo-transition.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {comboTransitionTicks} from "../src/combo-transition.js";
const options={rules:39,previousMode:"attack",previousTarget:1,mode:"attack",target:1,
  kind:"K",combo:{code:"PK",target:1,until:120},tick:100,windTicks:12,base:2.25,committed:true,excluded:false};
const sample=(changes={})=>comboTransitionTicks({...options,...changes});
test("mixed confirmed strings retain outgoing motion, with a longer kick transfer",()=>{
  assert.equal(sample(),6);
  assert.equal(sample({kind:"P",base:1.75}),4.5);
  assert.equal(sample({windTicks:6}),4);
  assert.equal(sample({windTicks:3}),2.25);
});
test("only a current same-target committed strike can extend its visual blend",()=>{
  for(const change of [{rules:38},{previousMode:"ready"},{mode:"grip"},{target:0},
    {previousTarget:0},{combo:null},{combo:{target:1,until:99}}, {committed:false},
    {excluded:true},{kind:"G"},{windTicks:NaN},{tick:NaN}])assert.equal(sample(change),2.25);
});
test("additional blending ends before contact whenever the wind permits it",()=>{
  for(const kind of ["P","K"])for(let windTicks=1;windTicks<=60;windTicks++){
    const base=kind==="K"?2.25:1.75;
    const duration=sample({kind,base,windTicks});
    assert.ok(duration>=base&&duration<=6);
    if(duration>base)assert.ok(duration<=Math.floor(windTicks)-2);
    assert.equal(duration,sample({kind,base,windTicks}));
  }
});
