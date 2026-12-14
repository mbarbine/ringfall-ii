// tests/pressure.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step} from "../src/simulation.js";
import {moves,roster} from "../src/league.js";
import {assistedStrike,forecast} from "../src/fight-sense.js";
import {pressure,pressureBook} from "../src/pressure.js";
import {arcs,pressureInside,insideChoice} from "../src/infighting.js";

test("Aftershock follows confirmed changes and replays under the original rules",()=>{
  for(const rules of [26,27,28,29,30,31]){
    const m=createMatch({rules,seed:777});
    const [f,p]=m.players;
    f.x=-.55;p.x=.55;
    for(let i=0;i<64;i++)step(m,[{act:({0:"punch",24:"punch",48:"kick"})[i]},{}]);
    const contacts=m.events.filter(e=>e.outcome==="hit");
    assert.deepEqual(contacts.map(e=>e.move),["jab","rail_cross","front_kick"]);
    assert.deepEqual(contacts.map(e=>e.pressure),rules>=27?[1,2,3]:[undefined,undefined,undefined]);
    assert.equal(!!p.reaction.surge,rules>=27);
    assert.equal(pressure(m,f,p),undefined);
  }
});

for(const rules of [27,28,29,30,31])test("broken exchanges cannot be cashed in under rules"+rules,()=>{
  const m=createMatch({rules}),[f,p]=m.players;
  const hit={slot:0,target:1,attacker:0,defender:1,t:0,outcome:"hit",pressure:2};
  for(const outcome of ["miss","evade","block","parry"]){
    m.events=[hit,{...hit,outcome,pressure:undefined}];
    assert.equal(pressure(m,f,p),undefined);
  }
  m.events=[hit];
  assert.equal(pressure(m,f,p),hit);
  assert.equal(pressure(m,p,f),undefined);
  m.tick=76;
  assert.equal(pressure(m,f,p),undefined);
});

for(const rules of [27,28,29,30,31])test("neutral choices are replayable, affordable and respect direct inputs under rules"+rules,()=>{
  const seen=new Set();
  for(const [i,{id}] of roster.entries()) {
    const m=createMatch({rules,format:"brawl",ids:[id,roster[(i+3)%roster.length].id],seed:300+i});
    const [f,p]=m.players;
    Object.assign(f,{x:0,z:0});
    for(let j=1;j<=100;j++){
      Object.assign(f,{chain:j,stamina:12+j%23});
      Object.assign(p,{x:.79+.12*(j%6),z:0,vx:j%3-1,vz:j%5-2,guard:j%3===0});
      const act=j%2?"kick":"punch",base=j%2?"front_kick":"jab";
      const pick=(extra={},booked=false)=>assistedStrike(m,f,p,{act,...extra},"",base,booked);
      const chosen=pick();
      assert.equal(pick(),chosen);
      assert.ok((act==="punch"?["jab","heavyStrike"]:["kick"]).includes(moves[chosen].animationKey),chosen);
      assert.ok(moves[chosen].staminaCost<=f.stamina);
      seen.add(chosen);
      for(const cmd of [{guard:true},{run:true},{x:.48},{z:-1}])assert.equal(pick(cmd),base);
      assert.equal(pick({},true),base);
    }
    const margin=v=>forecast(f,p,moves.jab,1.05,v,0).margin;
    assert.ok(margin(-1)>margin(1));
  }
  for(const [id] of pressureBook.flat())assert.ok(seen.has(id),id);
});

for(const rules of [27,28,29,30,31])test("inside brawling reserves stamina and preserves directional calls under rules"+rules,()=>{
  const m=createMatch({format:"brawl",rules}),[f,p]=m.players;
  f.stamina=7;
  const previous={side:-1,id:"yard_upper",chain:1};
  for(const act of ["punch","kick"]){
    const cmd={act,x:1};
    assert.deepEqual(pressureInside(m,f,p,cmd,previous),insideChoice(f,cmd,previous));
    const choice=pressureInside(m,f,p,{act},previous);
    assert.ok(arcs[choice.id].cost<=7);
    assert.equal(choice.side,1);
  }
});
