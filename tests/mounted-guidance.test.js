import test from "node:test";
import assert from "node:assert/strict";
import { createMatch, step } from "../src/simulation.js";
import { guidance } from "../src/controls.js";

const keys={KeyI:"guard",KeyJ:"punch",KeyK:"kick",KeyL:"grapple",KeyE:"action"};
function mount(seat) {
  const m=createMatch({rules:39,ids:["chad","dale"],closeStart:true}), f=m.players[seat], p=m.players[1-seat];
  Object.assign(f,{x:0,z:-1.35,angle:0});
  Object.assign(p,{mode:"down",age:30,duration:150,landed:true,x:0,z:.55,angle:0});
  const advance=(press={},defense={})=>step(m,seat?[defense,press]:[press,defense]);
  advance({guard:true,act:"punch"});
  assert.equal(f.action,"mount");
  return {m,f,p,advance};
}
test("both seats see either mounted strike and only their independently entered taps",()=>{
  for(const seat of [0,1]) {
    const {m,f,advance}=mount(seat);
    assert.deepEqual([guidance(m,f,keys).punch,guidance(m,f,keys).kick],["Head strike","Body hook"]);
    assert.match(guidance(m,f,keys).cue,/Choose either/);
    advance({act:"kick"});
    advance();
    advance({act:"kick"});
    const snapshot=JSON.stringify(m);
    assert.equal(guidance(m,f,keys).cue,"Body › Body queued · Dodge clears uncommitted taps");
    assert.equal(JSON.stringify(m),snapshot);
    advance({act:"dodge"});
    assert.match(guidance(m,f,keys).cue,/Choose either/);
    for(let i=0;i<110;i++)advance();
    assert.equal(m.events.filter(e=>e.mat&&e.move==="mount"&&e.zone==="head").length,0);
  }
});
test("grounded coach doesn't recommend an unaffordable escape",()=>{
  const {m,f,p,advance}=mount(0);
  while(f.age<28)advance();
  assert.equal(guidance(m,p,keys).kick,"Kick off");
  p.stamina=3;
  assert.match(guidance(m,p,keys).cue,/Escape needs stamina/);
  assert.equal(guidance(m,p,keys).kick,"Wait");
});


test("mat practice shows the first strike window and acknowledges a queued punch",()=>{
  const {m,f,advance}=mount(0);
  m.options.mode="training";
  m.options.drill="mat";
  for(let i=0;i<34;i++)advance();
  assert.match(guidance(m,f,keys).cue,/Punch now.*Kick/);
  advance({act:"punch"});
  assert.match(guidance(m,f,keys).cue,/Head queued/);
});
