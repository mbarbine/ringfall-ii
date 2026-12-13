// tests/carry.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { createMatch,step } from "../src/simulation.js";
import { packFrame,readFrame,sampleFrame } from "../src/broadcast.js";
import { landings,releaseTick,landingPath } from "../src/carry.js";
import { carryAdvice } from "../src/controls.js";
import { measureBout } from "../src/card-lab.js";

function lift(slot=0,rules=17) {
  const m=createMatch({rules});
  m.players[0].x=-.45;
  m.players[1].x=.45;
  const play=(attack={},defense={})=>step(m,{[slot]:attack,[1-slot]:defense});
  play({act:"grapple"});
  play({act:"prop"});
  const a=m.players[slot], b=m.players[1-slot];
  assert.equal(a.mode,"carrier");
  if(rules>=17)assert.equal(a.age,b.age);
  return {a,b,m,play};
}
const read=m=>readFrame(createMatch(m.options),JSON.parse(JSON.stringify(packFrame(m))));

test("each carry choice lands once in the predicted lane in either seat, with a matching room frame",()=>{
  assert.equal(new Set(landings.map(l=>l.id)).size,8);
  for(const slot of [0,1])for(const [i,lane] of landings.entries()){
    const {a,b,m,play}=lift(slot);
    play({act:lane.act,guard:i>=4});
    const path=landingPath(a);
    assert.equal(read(m).players[slot].rack.id,lane.id);
    while(a.mode==="carrier" && m.tick<100)play();
    assert.equal(m.tick,releaseTick+2);
    assert.equal(a.action,lane.id);
    assert.equal(b.age,0);
    assert.equal(a.mode,"throw");
    const frame=read(m);
    assert.equal(frame.players[1-slot].rack.id,lane.id);
    for(let j=0;j<a.duration-1;j++) {
      play({},b.age===8?{act:"grapple"}:{});
      assert.equal(b.hp,100);
      assert.equal(b.mode,"thrown");
    }
    play();
    assert.equal(b.mode,"down");
    assert.ok(b.hp<100);
    assert.ok(Math.hypot(path.x-b.x,path.z-b.z)<1e-6);
    assert.equal(m.events.filter(e=>e.carry && e.move===lane.id && e.outcome==="hit").length,1);
    assert.equal(read(m).players[1-slot].rack,null);
  }
});

test("a late change, cancellation and side steering survive the lift",()=>{
  const targets=[];
  for(const z of [-1,1]){
    const {a,b,play}=lift();
    play({act:"punch"});
    play({act:"dodge"});
    for(let i=0;i<47;i++)play();
    assert.equal(a.mode,"carrier");
    play({act:"grapple",z});
    const path=landingPath(a);
    targets.push(path.z);
    for(let i=0;i<65;i++)play();
    assert.equal(b.mode,"down");
    assert.ok(Math.abs(path.z-b.z)<.0001);
  }
  assert.ok(targets[0]<-1 && targets[1]>1);
  const {a,play}=lift();
  play({act:"punch"});
  play({act:"action",guard:true});
  for(let i=0;i<36;i++)play();
  assert.equal(a.action,"suplex");
});

test("every escape frame matches the cue, and either seat can take rear control at a stamina cost",()=>{
  for(const slot of [0,1])for(const at of [19,20,37,38])for(const guard of [false,true]){
    const {m,a,b,play}=lift(slot);
    play({act:"kick"});
    while(a.age<at-1)play();
    const open=at===20||at===37;
    assert.equal(carryAdvice(m,b,{},true,false).stage==="slip",open);
    const before=b.stamina;
    play({act:"punch"},{act:"grapple",guard});
    if(open) {
      assert.equal(b.mode,guard?"grip":"sidestep");
      assert.equal(b.stamina,before-(guard?16:0));
      assert.equal(a.throws,0);
      for(let i=0;i<22;i++)play();
      assert.equal(b.mode,guard?"grip":"ready");
      assert.equal(b.rack,null);
      if(guard){
        assert.equal(b.rear,true);
        play({},{act:"punch"});
        assert.equal(b.action,"german_suplex");
      }
    } else assert.equal(b.mode,at===38?"thrown":"carried");
  }
});

test("rules 16 retain the historical fallback and pre-window release",()=>{
  for(const act of ["kick","grapple"]){
    const {a,play}=lift(0,16);
    for(let i=0;i<13;i++)play();
    play({act});
    assert.equal(a.action,"slam");
  }
});

test("Fight Lab records landed releases separately from escapes and misses",()=>{
  const options={ids:["chad","dale"],difficulty:"hard",venue:"yard",seed:7195,rules:17};
  const bout=measureBout(options);
  assert.ok(bout.carries.landed.includes("suplex"));
  assert.ok(bout.carries.attempts>=bout.carries.landed.length);
  assert.deepEqual(bout,measureBout(options));
});

test("room interpolation switches both wrestlers together on the authority's release tick",()=>{
  const {m,play}=lift();
  play({act:"action",guard:true});
  while(m.tick<38)play();
  const a=read(m);
  for(let i=0;i<5;i++)play();
  const b=read(m);
  assert.deepEqual(sampleFrame(a,b,39.5).players.map(p=>p.mode),["carrier","carried"]);
  const release=sampleFrame(a,b,40.5).players;
  assert.deepEqual(release.map(p=>p.mode),["throw","thrown"]);
  assert.ok(release.every(p=>p.age===.5 && p.rack.id==="suplex" && p.fromCarry));
});
