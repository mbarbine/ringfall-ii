// tests/continuation-receipts.test.js
// Real airborne, landing and rope phases must retain or explicitly close each press.
import assert from "node:assert/strict";
import test from "node:test";
import {createMatch,step,currentRules} from "../src/simulation.js";
import {profiles} from "../src/breakaway.js";

const commands=(seat,input)=>({[seat]:input,[1-seat]:{}});
const closed=(f,id)=>f.inputReceipts.filter(r=>r.pressId===id &&
  ["started","rejected","canceled","expired"].includes(r.status));
const until=(m,tick)=>{while(m.tick<tick)step(m,[{},{}]);};

test("six directional Fly calls pay for their authored launch and retain their press in either seat",()=>{
  const calls=[[{z:-1},"skywheel_high_kick"],[{z:1},"orbit_sweep"],
    [{x:-1},"comet_high_elbow"],[{x:1},"split_boot_kick"],
    [{x:1,z:-1},"roll_high_kick"],[{x:-1,z:1},"butterfly_side_kick"]];
  for(const seat of [0,1])for(const [direction,id] of calls) {
    const m=createMatch({rules:currentRules,closeStart:true,seed:424}),f=m.players[seat],energy=f.stamina;
    step(m,commands(seat,{act:"fly",pressId:1,...direction}));
    assert.equal(f.mode,"attack");assert.equal(f.action,id);assert.ok(f.flight);
    assert.ok(Math.abs(energy-f.stamina-profiles[id].cost)<1e-9);
    assert.equal(f.actionPressId,1);assert.equal(f.actionStartedAt,1);
    assert.deepEqual(closed(f,1).map(r=>[r.act,r.status,r.move]),[["fly","started",id]]);
  }
});

test("a booked aerial follow-up waits for the launch to land and begins once",()=>{
  const m=createMatch({rules:currentRules,closeStart:true,seed:424}),f=m.players[0];
  step(m,[{act:"fly",x:-1,pressId:1},{guard:true}]);
  step(m,[{act:"punch",pressId:2},{guard:true}]);
  const end=f.duration;
  while(!closed(f,2).length && m.tick<70) {
    const before=f.age,flight=f.flight,confirmed=f.confirmed;
    step(m,[{},{guard:true}]);
    if(closed(f,2).length)assert.ok(!flight || before+1>=end-(confirmed?3:0));
  }
  assert.deepEqual(closed(f,2).map(r=>[r.act,r.status]),[["punch","started"]]);
  assert.equal(f.actionPressId,2);assert.equal(f.flight,null);
  const seq=f.inputReceiptSeq;
  step(m,[{act:"punch",pressId:2},{guard:true}]);
  assert.equal(f.inputReceiptSeq,seq);
});

// The previous expectation deliberately canceled two accepted hand strikes on Fly.
// It contradicts the Dec 19 physical-edge contract; preserve the old behavior in
// the outgoing epoch rather than silently re-baselining published recordings.
test("a fresh direct strike retains the waiting physical strike tail",()=>{
  for(const seat of [0,1]) {
    const m=createMatch({rules:currentRules,closeStart:true,seed:424}),f=m.players[seat];
    const play=input=>step(m,{[seat]:input,[1-seat]:{guard:true}});
    for(let id=1;id<=3;id++)play({act:"punch",pressId:id});
    assert.deepEqual(f.pendingPresses.map(e=>e.command.pressId),[2,3]);
    play({act:"fly",x:-1,pressId:4});
    assert.deepEqual(f.pendingPresses.map(e=>e.command.pressId),[2,3,4]);
    while(!closed(f,4).length && m.tick<200)play({});
    for(const id of [1,2,3,4])assert.deepEqual(closed(f,id).map(r=>r.status),["started"],"seat "+seat+" press "+id);
    assert.deepEqual(closed(f,4).map(r=>[r.act,r.status,r.move]),[["fly","started","comet_high_elbow"]]);
    const rows=[1,2,3,4].map(id=>closed(f,id)[0]);
    for(let i=1;i<rows.length;i++)assert.ok(rows[i].tick>rows[i-1].tick);
    assert.equal(new Set(rows.map(r=>r.actionInstance)).size,4);
    assert.equal(f.pendingPresses.length,0);
  }
});

test("late landing calls retain their physical identity through the fall and reject unavailable Drag explicitly",()=>{
  const calls={kung:"leg_drop",smack:"mount",slam:"powerbomb",headbutt:"head_plunge",fly:"senton",drag:null};
  for(const [act,id] of Object.entries(calls)) {
    const m=createMatch({rules:currentRules,closeStart:true,seed:424}),f=m.players[0];
    step(m,[{act:"slam",x:1,z:1,pressId:1},{}]);until(m,56);
    assert.equal(f.mode,"throw");assert.equal(f.action,"falls_cutter");
    step(m,[{act,pressId:2},{}]);
    assert.equal(f.afterThrow.cmd.pressId,2);assert.equal(f.afterThrow.cmd.pressedAt,57);
    const queued=f.inputReceiptSeq;
    step(m,[{act,pressId:2},{}]);
    assert.equal(f.inputReceiptSeq,queued,"retransmission cannot reject the original queued edge");
    assert.equal(f.afterThrow.cmd.pressId,2);
    until(m,175);
    const rows=closed(f,2);
    assert.equal(rows.length,1,act);assert.equal(rows[0].act,act);assert.equal(rows[0].pressedAt,57);
    if(id) {
      assert.equal(rows[0].status,"started",act);assert.equal(rows[0].move,id);
      assert.ok(m.events.some(e=>e.move===id && e.outcome==="hit"),act);
    } else {
      assert.deepEqual([rows[0].status,rows[0].reason],["rejected","landing-unavailable"]);
      assert.equal(m.events.some(e=>e.move==="grapple_miss"),false);
    }
    assert.equal(f.afterThrow,undefined);assert.equal(f.groundPress,undefined);
  }
});

test("neutral before a booked landing closes the press without a later mount",()=>{
  const m=createMatch({rules:currentRules,closeStart:true,seed:424}),f=m.players[0];
  step(m,[{act:"slam",x:1,z:1,pressId:1},{}]);until(m,56);
  step(m,[{act:"smack",pressId:2},{}]);
  step(m,[{neutral:true},{}]);
  assert.equal(f.afterThrow,undefined);
  assert.deepEqual(closed(f,2).map(r=>[r.status,r.reason]),[["canceled","ownership"]]);
  until(m,175);
  assert.equal(m.events.some(e=>e.move==="mount"),false);
  assert.equal(closed(f,2).length,1);
});

test("a real rope load books one reply and Guard or neutral cancels it without a hidden return",()=>{
  for(const stop of [null,"guard","neutral"]) {
    const m=createMatch({rules:currentRules,closeStart:true,opening:"rail",seed:424}),f=m.players[1];
    step(m,[{act:"headbutt",pressId:1},{}]);until(m,12);
    assert.equal(f.wire.t,9);assert.equal(f.mode,"stun");
    step(m,[{},{act:"punch",pressId:1}]);
    assert.equal(f.wirePress.pressId,1);assert.equal(f.wire.reply,"punch");
    assert.equal(f.actionTransitions.at(-1).tick,13);
    const seq=f.inputReceiptSeq;
    step(m,[{},{act:"punch",pressId:1}]);
    assert.equal(f.inputReceiptSeq,seq);
    if(stop) {
      step(m,[{},stop==="guard"?{guard:true}:{neutral:true}]);
      assert.ok(f.wirePress==null);assert.ok(f.wire,"the loaded rope remains a physical motion");
      assert.equal(f.actionTransitions.at(-1).tick,15);
    }
    until(m,55);
    assert.equal(f.wire,undefined);assert.equal(f.wirePress,undefined);
    assert.deepEqual(closed(f,1).map(r=>[r.status,r.reason]),
      [[stop?"canceled":"started",stop==="guard"?"defense":stop==="neutral"?"ownership":"rope-return"]]);
    assert.equal(m.events.some(e=>e.type==="rally"),!stop);
    assert.equal(m.events.some(e=>e.type==="escape" && e.label==="Braced on the ropes"),stop==="guard");
  }
});
