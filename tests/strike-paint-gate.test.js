import test from "node:test";
import assert from "node:assert/strict";
import {impactPaintGate,impactPaintDeadline,localMovingStrike} from "../src/combat-clock.js";
import {createMatch,step} from "../src/simulation.js";

test("later punch and kick advance to a moving pose across both player seats",()=>{
  for(const [act,gap] of [["punch",1],["kick",1.2]])for(const slot of [0,1]){
    const m=createMatch({rules:39,mode:"singles",ids:["chad","dale"],venue:"dome",closeStart:true,seed:71});
    const f=m.players[slot],p=m.players[1-slot];
    for(let i=0;i<330;i++)step(m,{0:{},1:{}});
    Object.assign(f,{x:-gap/2,z:0,angle:Math.PI/2,mode:"ready",speed:0,stamina:100});
    Object.assign(p,{x:gap/2,z:0,angle:-Math.PI/2,mode:"ready",speed:0,stamina:100});
    step(m,{[slot]:{act,pressId:1},[1-slot]:{}});
    assert.ok(!localMovingStrike(m,false,false,slot));
    step(m,{0:{},1:{}});
    assert.ok(localMovingStrike(m,false,false,slot),JSON.stringify({act,slot,tick:m.tick,age:f.age,mode:f.mode}));
    assert.ok(!localMovingStrike(m,true,false,slot));
    assert.ok(!localMovingStrike(m,false,true,slot));
    assert.ok(!localMovingStrike({...m,version:38},false,false,slot));
    step(m,{0:{},1:{}});
    assert.ok(!localMovingStrike(m,false,false,slot));
  }
});

test("a hidden frame cannot hold input beyond the strike deadline; the next draw can still show a current pose",()=>{
  const m={tick:555};
  const pending={game:m,tick:m.tick,at:2000,strikePose:true};
  for(const realTime of [true,false]){
    assert.equal(impactPaintGate(pending,m,false,2020,true,realTime),"wait");
    assert.equal(impactPaintGate(pending,m,false,2000+impactPaintDeadline,false,realTime),"clear");
    assert.equal(impactPaintGate(pending,m,false,2200,false,realTime,true),"wait");
    assert.equal(impactPaintGate(pending,m,true,2020,false,realTime,true),"clear");
    assert.equal(impactPaintGate(pending,{...m},false,2020,false,realTime,true),"clear");
  }
  const normal={...pending,strikePose:false};
  assert.equal(impactPaintGate(normal,m,false,2200,false,true,true),"clear");
  m.tick++;
  assert.equal(impactPaintGate(pending,m,false,2020,false,true,true),"clear");
});
