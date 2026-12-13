// tests/opening.test.js
import test from "node:test";
import assert from "node:assert/strict";
import { createMatch,step } from "../src/simulation.js";
import { roster,venues } from "../src/league.js";
import { openingPlan,openingStep } from "../src/opening.js";
import { runCard } from "../src/card-lab.js";

test("all six opening approaches yield to contact, pressure, the ropes and the normal rules",()=>{
  const seen=new Set();
  for(const {id} of roster)for(const venue of Object.keys(venues)){
    const m=createMatch({ids:[id,id==="chad"?"dale":"chad"],venue,seed:seen.size+900});
    const [a,b]=m.players;
    const approach=()=>openingStep(m,a,b,3.3,1,0);
    seen.add(openingPlan(m,a).kind);
    const command=approach();
    assert.ok(Number.isFinite(command.x)&&Number.isFinite(command.z));
    assert.equal(command.act,undefined);
    assert.deepEqual(approach(),command);
    b.mode="attack";
    assert.equal(approach(),undefined);
    b.mode="ready";
    b.hits++;
    assert.equal(approach(),undefined);
    b.hits--;
    a.x=venues[venue].x-.5;
    assert.equal(approach(),undefined);
    a.x=0;
    m.tick=133;
    assert.equal(approach(),undefined);
    m.tick=0;
    m.version=17;
    assert.equal(approach(),undefined);
  }
  assert.equal(seen.size,6);
});

test("changing venue varies clean opening exchanges without delaying engagement or changing old tapes",()=>{
  const sample=(rules)=>{
    const openings=new Set();
    for(let i=0;i<32;i++)for(const venue of Object.keys(venues)){
      const ids=[roster[i%roster.length].id,roster[(i+5)%roster.length].id];
      const m=createMatch({ids,rules,venue,seed:72100+i,difficulty:"hard"});
      const hits=[];
      let first;
      while(m.tick<1800 && !m.result && hits.length<4){
        const n=m.serial;
        step(m);
        if(m.serial===n)continue;
        for(const e of m.events){
          if(e.n<=n)continue;
          if(e.outcome==="hit" && e.move)hits.push(e.move);
          if(e.outcome==="hit" || e.outcome==="block" || e.type==="grip" || e.type==="parry")first??=m.tick;
        }
      }
      assert.ok(first<300,"opening timeout at "+m.options.seed+" in "+venue);
      if(hits.length===4)openings.add(hits.join("/"));
    }
    return openings.size;
  };
  const old=sample(17), updated=sample(18);
  assert.ok(updated>old*1.25,updated+" openings vs "+old);
});

test("Fight Lab records the first engagement and clean four-move openings",()=>{
  const card=runCard(1797098400000);
  assert.ok(card.firstSeconds>0 && card.firstSeconds<5);
  assert.ok(card.openings>=2 && card.openings<=card.count);
  assert.ok(card.pick.firstSeconds>0);
});

test("a CPU waits for the landing and respects a roll after a reversed shoulder lift",()=>{
  const m=createMatch({ids:["chad","dale"],seed:60149,venue:"yard",difficulty:"hard",rules:18});
  while(m.tick<1030 && !m.result)step(m);
  const hit=m.events.at(-1);
  assert.equal(hit.move,"german_suplex");
  assert.equal(hit.outcome,"hit");
  const normal=structuredClone(m);
  const rider=m.players[hit.defender];
  step(m,{[rider.slot]:{act:"action",z:1}});
  assert.ok(rider.wake);
  for(let i=0;i<85;i++) {
    step(m,{[rider.slot]:{}});
    step(normal);
    assert.ok(!m.events.some(e=>e.type==="hoist" && e.t>hit.t));
  }
  assert.equal(rider.mode,"ready");
  const next=normal.events.find(e=>e.type==="hoist" && e.t>hit.t);
  assert.ok(next && next.t-hit.t>=24);
});

test("the automatic carry view keeps the shoulder line broad with a bounded orbit",async()=>{
  const {shoulderYaw}=await import("../src/director.js");
  for(let angle=-Math.PI;angle<=Math.PI;angle+=.04) {
    const seek=shoulderYaw(angle,null,0);
    assert.ok(Math.abs(Math.cos(seek-angle))>.94);
    let yaw=0;
    for(let i=0;i<24;i++) {
      const next=shoulderYaw(angle,yaw,1/60);
      assert.ok(Math.abs(next-yaw)<=.056);
      yaw=next;
    }
    assert.ok(Math.abs(Math.cos(yaw-angle))>.94);
  }
});
