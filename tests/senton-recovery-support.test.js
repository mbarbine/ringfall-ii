import assert from "node:assert/strict";
import test from "node:test";
import {createMatch,step} from "../src/simulation.js";
import {sentonRecoverySupport,supportHeight} from "../src/senton-recovery-support.js";
const ready=f=>Object.assign(f,{mode:"ready",x:0,z:-1.35,angle:0,stamina:100});
const down=f=>Object.assign(f,{mode:"down",age:30,duration:150,landed:true,x:0,z:.55,angle:0,stamina:90,hp:100});

test("a real Senton uses hands before boots on both seats and never posts on an evade",()=>{
 for(const seat of [0,1])for(const evade of [false,true]){
  const m=createMatch({rules:39,ids:["chad","dale"],closeStart:true}),a=ready(m.players[seat]),p=down(m.players[1-seat]);
  const run=(attack={},defense={})=>step(m,{[seat]:attack,[1-seat]:defense});
  run({act:"fly",pressId:1});assert.equal(a.action,"senton");
  const samples=[];
  for(let tick=0;tick<90&&a.mode==="mat";tick++){
    const g=a.matPlay,before=JSON.stringify(m);
    const leading=sentonRecoverySupport(39,a,true),trailing=sentonRecoverySupport(39,a,false);
    samples.push([g.landed,a.age-g.impact,leading,trailing]);
    assert.equal(JSON.stringify(m),before);
    if(!g.landed || evade)assert.equal(leading,null);
    assert.equal(sentonRecoverySupport(38,a,true),null);
    run({},evade&&tick===8?{act:"dodge",x:1,pressId:1}:{});
  }
  const e=m.events.find(v=>v.move==="senton"&&v.outcome);
  assert.equal(e?.outcome,evade?"evade":"hit");
  if(evade)assert.ok(samples.every(s=>s[2]===null&&s[3]===null));
  else{
    const hand=samples.find(s=>s[2]?.hand===1);
    const trailingHand=samples.find(s=>s[3]?.hand===1);
    const boot=samples.find(s=>s[2]?.boot===1);
    const trailingBoot=samples.find(s=>s[3]?.boot===1);
    assert.deepEqual([hand?.[1],trailingHand?.[1],boot?.[1],trailingBoot?.[1]],[12,16,20,24]);
    assert.equal(supportHeight(.37,.076,hand[2].hand),.076);
    assert.equal(supportHeight(.22,.128,boot[2].boot),.128);
    assert.ok(samples.slice(-1).every(s=>s[2]===null&&s[3]===null),"last frame releases");
  }
 }
});
