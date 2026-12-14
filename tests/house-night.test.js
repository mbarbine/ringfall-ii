// tests/house-night.test.js
import test from "node:test";
import assert from "node:assert/strict";
import { createMatch, step } from "../src/simulation.js";
import { legLoad, traceKick } from "../src/footwork.js";
import { packFrame, readFrame } from "../src/broadcast.js";
import { booking, runIn } from "../src/run-in.js";
import { leaveMark } from "../src/wear.js";
import { Recorder } from "../src/recorder.js";

function attempt(x,z,guard,defence,range=1.1,rules=11) {
  const m=createMatch({rules});
  m.players[0].x=-(m.players[1].x=range/2);
  for(let i=0;i<75;i++) step(m,[i?{}:{x,z,act:"kick",guard},{guard:defence}]);
  assert.equal(m.events.length,1);
  return m;
}

test("eight diagonal kicks distinguish clean contact, guard and open space",()=>{
  for(const [x,z,normal,shift] of [
    [-1,-1,"crescent_kick","wheel_kick"], [1,-1,"axe_kick","heel_drop_kick"],
    [-1,1,"sweep_kick","inside_reap_kick"], [1,1,"low_shin_kick","inside_shin_kick"]
  ]) for(const guard of [false,true]) {
    const move=guard?shift:normal;
    const m=attempt(x,z,guard,false), defender=m.players[1], e=m.events[0];
    assert.equal(e.move,move);
    assert.equal(e.outcome,"hit");
    assert.equal(e.zone,z>0?"leg":"head");
    assert.equal(e.legSide,z>0?(guard?1:-1):undefined);
    if(z>0) {
      assert.equal(defender.legHit.side,e.legSide);
      assert.ok(legLoad(defender,m.tick)>0 && legLoad(defender,m.tick)<legLoad(defender,e.t));
      assert.equal(legLoad(defender,e.t+225),0);
    }
    const block=attempt(x,z,guard,true), miss=attempt(x,z,guard,false,3.6);
    assert.equal(block.events[0].outcome,"block");
    assert.equal(miss.events[0].outcome,"short");
    assert.ok(block.players[1].hp>defender.hp);
    assert.equal(miss.players[1].hp,100);
    for(const neutral of [block,miss]) {
      assert.equal(neutral.players[1].legHit,undefined);
      assert.equal(neutral.players[1].wear,undefined);
      assert.equal(neutral.spots,undefined);
    }
    if(guard) assert.notEqual(attempt(x,z,true,false,1.1,10).events[0].move,move);
  }
});

test("boot arcs have distinct midpoints and leave both endpoints to the reach solver",()=>{
  const paths=new Set();
  for(const id of ["sweep_kick","low_shin_kick","axe_kick","crescent_kick","wheel_kick","heel_drop_kick","inside_reap_kick","inside_shin_kick","roundhouse","thrust","front_kick"]) {
    for(const t of [0,.6,1]) {
      const point={x:0,y:0,z:0};
      traceKick(point,id,1,t);
      if(t===.6) paths.add(JSON.stringify(point));
      else assert.ok(Math.hypot(point.x,point.y,point.z)<1e-10);
    }
  }
  assert.equal(paths.size,11);
});

test("injury slows movement and expires without a permanent speed loss",()=>{
  const sound=createMatch(),hurt=createMatch();
  hurt.players[0].legHit={load:1,t:0,side:-1};
  for(let i=0;i<15;i++) for(const m of [hurt,sound])step(m,[{z:1},{}]);
  assert.ok(hurt.players[0].z<sound.players[0].z);
  for(const m of [hurt,sound]) {
    for(let i=0;i<250;i++)step(m,[{},{}]);
    for(let i=0;i<8;i++)step(m,[{z:-1},{}]);
  }
  assert.ok(Math.abs(hurt.players[0].speed-sound.players[0].speed)<.001);
});

test("the same local match reconstructs a single run-in from before entry and during contact",()=>{
  for(const [rules,seed,end,outcome] of [
    [12,4,1843,"fan-out"],[12,23,1690,"fan-ko"],[12,10,1583,"fan-aid"],
    [13,4,2170,"fan-out"],[13,811,1857,"fan-ko"],[13,10,1755,"fan-aid"]
  ]) {
    const tape=new Recorder({rules,seed,difficulty:"hard"});
    const events=[];
    while(!tape.match.result) events.push(...tape.advance());
    assert.equal(events.filter(e=>e.type==="fan-in").length,1);
    const guest=tape.match.visitor;
    assert.equal(guest.outcome,outcome);
    assert.equal(guest.end,end);
    assert.equal(events.filter(e=>e.type===outcome).length,1);
    assert.equal(tape.seek(guest.start-1).visitor,undefined);
    const before=tape.seek(end-1);
    const hype=before.players[guest.slot].hype;
    assert.equal(before.visitor.outcome,undefined);
    const after=tape.seek(end);
    assert.deepEqual(after.visitor,guest);
    const actor=after.players[guest.actor];
    if(outcome==="fan-out") assert.ok(actor.guard && guest.toZ>4.25);
    if(outcome==="fan-ko") assert.ok(actor.hit && actor.action==="uppercut");
    if(outcome==="fan-aid") assert.equal(actor.hype,Math.min(100,hype+12));
    assert.deepEqual(tape.seek(end+22).visitor,guest);
  }
});

test("guest booking respects match type, ring, cover and a live hold",()=>{
  const tick=booking(4);
  assert.ok(tick>0);
  for(const options of [{mode:"online"},{mode:"tag"},{mode:"training"},{mode:"gauntlet"},
    {mode:"royale"},{venue:"backstage"},{format:"ironman"},{format:"brawl"},{}]) {
    const m=createMatch({...options,seed:4});
    m.tick=tick;
    m.events=[{type:"combo",t:tick-20}];
    const emit=(_m,type)=>({type});
    if(Object.keys(options).length) {
      runIn(m,emit);
      assert.equal(m.visitor,undefined);
      continue;
    }
    for(const state of ["pin","lock"]) {
      m[state]={};
      runIn(m,emit);
      assert.equal(m.visitor,undefined);
      m[state]=null;
    }
    runIn(m,emit);
    assert.equal(m.visitor.start,tick);
    m.tick+=70;
    m.pin={};
    runIn(m,emit);
    assert.equal(m.visitor.outcome,"fan-exit");
  }
});

test("room frames keep bounded canvas marks, cloth and leg condition through a delta",()=>{
  for(const rules of [31,38,39]) {
    const m=createMatch({rules,mode:"online"}),cap=rules>=38?32:12;
    const p=m.players[0];
    for(let i=1;i<=cap+1;i++){
      m.tick=i;
      leaveMark(m,p,1,.7);
    }
    p.fabric=.74;
    p.legHit={side:1,t:13,load:.6};
    const frame=readFrame(createMatch(m.options),JSON.parse(JSON.stringify(packFrame(m))));
    assert.equal(frame.spots.length,cap);
    assert.equal(frame.spots[0].t,2);
    assert.equal(frame.players[0].fabric,p.fabric);
    assert.deepEqual(frame.players[0].legHit,p.legHit);
    const packet=packFrame(m,1,m.objects,m.marks);
    assert.equal(packet.spots,undefined);
    assert.deepEqual(readFrame(frame,packet).spots,m.spots);
    step(m,[{},{}]);
    leaveMark(m,p,-1,.8);
    m.events.push({n:2,t:m.tick,mark:true});
    const update=readFrame(frame,packFrame(m,1,m.objects,m.marks));
    assert.equal(frame.spots.at(-1).t,cap+1);
    assert.equal(update.spots.at(-1).t,cap+2);
  }
});
