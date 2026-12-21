// tests/pursuit.test.js
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {historicalSnapshotExpected} from "./helpers/historical-snapshot-expectation.js";
import test from "node:test";
import {createMatch,step} from "../src/simulation.js";
import {roster,moves} from "../src/league.js";
import {chaseCue,chaseWindow,chaseCost} from "../src/pursuit.js";
import {packFrame,readFrame,sampleFrame} from "../src/broadcast.js";
import {assistedStrike,leadStep} from "../src/fight-sense.js";
import {observeDecisions} from "../src/exchange-read.js";

const action={act:"action"};
const room=m=>readFrame(createMatch(m.options),JSON.parse(JSON.stringify(packFrame(m))));
function setup(slot=0,rules=29) {
  const m=createMatch({rules,seed:4004,venue:"yard"});
  const a=m.players[slot],b=m.players[1-slot];
  m.players[0].x=-.54;m.players[1].x=.54;a.hype=100;
  const play=(input={},defense={})=>step(m,{[slot]:input,[1-slot]:defense});
  play(action);
  return {m,a,b,play};
}

test("every roster pairing can learn Pursuit on either boundary and a single press falls short",()=>{
  for(const f of roster)for(const p of roster) {
    if(f===p)continue;
    const wind=Math.round(moves["signature_"+f.id].anticipationDuration*60);
    for(const follow of [1,wind-11,-1]) {
      const m=createMatch({mode:"training",drill:"pursuit",seed:521,ids:[f.id,p.id]});
      for(let t=0;t<170&&!m.result;t++)step(m,{0:t===0 || t===follow?action:{}});
      const hits=m.events.filter(e=>e.outcome==="hit");
      assert.equal(hits.length,Number(follow>0),[f.id,p.id,follow].join("/"));
      if(follow>0) {
        assert.ok(hits[0].pursued);
        assert.equal(m.result?.method,"Drill complete");
      } else {
        assert.equal(m.progress,0);
        assert.ok(m.events.some(e=>e.outcome==="miss" || e.outcome==="short"));
      }
    }
  }
});

test("Pursuit stays on its original line, charges once and leaves guard, dodge and movement live",()=>{
  for(const slot of [0,1])for(const defense of ["stay","guard","dodge","side"]) {
    const {m,a,b,play}=setup(slot);
    const angle=a.angle,stamina=a.stamina;
    for(let t=1;t<150;t++) {
      play(t===8||t===13?action:{},defense==="guard"?{guard:true}:
        defense==="side" && t>10?{z:1}:defense==="dodge" && t===41?{act:"dodge"}:{});
      if(t===8) {
        assert.ok(a.stepIn?.drive);
        assert.equal(chaseCue(m,b,a).defend,true);
        assert.equal(chaseCue(m,b,a).fill,1);
      }
      if(t===14) {
        assert.equal(a.stamina,stamina-chaseCost);
        assert.equal(a.stepIn.angle,angle);
        assert.equal(a.stepIn.drive.t,9);
        if(defense==="stay")assert.ok(chaseCue(m,b,a).fill<1);
        assert.equal(chaseWindow(m,a),undefined);
      }
      if(b.mode==="thrown")assert.equal(b.hp,100);
    }
    const contacts=m.events.filter(e=>e.outcome);
    assert.equal(contacts.length,1);
    if(defense==="guard")assert.equal(contacts[0].outcome,"block");
    else if(defense==="stay")assert.equal(contacts[0].type,"signature");
    else assert.equal(b.hp,100);
  }
});

test("the clock, reserve, intervening obstacle and version all close the same prompt",()=>{
  for(const reason of ["late","reserve","table","old","other-side","different-target"]) {
    const {m,a,b,play}=setup(0,reason==="old"?28:29);
    play();
    if(reason==="late")while(a.age<Math.round(moves[a.action].anticipationDuration*60)-11)play();
    if(reason==="reserve")a.stamina=chaseCost-.1;
    if(reason==="table")Object.assign(m.table,{x:0,z:0,broken:false});
    if(reason==="other-side")b.outside=true;
    if(reason==="different-target")b.z=.75;
    assert.ok(!chaseWindow(m,a),reason);
    play(action);
    assert.ok(!a.stepIn?.drive,reason);
  }
});

test("a room sample hides the follow step until the input and shows the paired lift at contact",()=>{
  for(const slot of [0,1]) {
    const {m,a,play}=setup(slot);
    for(let t=0;t<7;t++)play();
    const before=room(m);
    play();play(action);play();play();
    const after=room(m);
    assert.equal(sampleFrame(before,after,9).players[slot].stepIn.drive,undefined);
    const booked=sampleFrame(before,after,10).players[slot];
    assert.equal(booked.stepIn.drive.t,10);
    assert.equal(booked.stamina,after.players[slot].stamina);
    const impact=Math.ceil(moves[a.action].anticipationDuration*60)+1;
    while(m.tick<impact-2)play();
    const start=room(m);
    for(let i=0;i<4;i++)play();
    const end=room(m);
    assert.deepEqual(sampleFrame(start,end,impact-1).players.map(f=>f.mode),slot?["ready","attack"]:["attack","ready"]);
    assert.deepEqual(sampleFrame(start,end,impact).players.map(f=>f.mode),slot?["thrown","throw"]:["throw","thrown"]);
  }
});

test("a late neutral reply prioritizes an affordable contact before the deadline",()=>{
  for(const [i,f] of roster.entries()){
    const m=createMatch({seed:9721+i,ids:[f.id,roster[(i+4)%roster.length].id]});
    const [a,b]=m.players;a.x=-.51;b.x=.51;m.tick=16;
    m.events=[{slot:0,target:1,t:1,attacker:1,defender:0,type:"block",outcome:"block"}];
    const pick=cmd=>assistedStrike(m,a,b,{act:"punch",...cmd},"","uppercut",false);
    const strike=moves[pick({})];
    assert.ok(Math.ceil(strike.anticipationDuration*60)<=11,strike.id);
    assert.ok(leadStep(m,a,b,strike).margin>=0);
    assert.equal(pick({z:-1}),"uppercut");
  }
});

test("Crossfire CPU finishes match the released rules 28 full state",()=>{
  for(const [format,digest] of [
    ["standard","ffb89ab9bcea99257d12b9e502097a3ef18eca90b84d290244ceb3d47a72193d"],
    ["brawl","41fd22a67caf9f80d929c7654919aff8456bbc35731f13ec51608c7b22925c47"]
  ]) {
    const m=createMatch({rules:28,seed:98312,format,venue:"yard",difficulty:"hard"});
    while(!m.result && m.tick<54000)step(m);
    const expected=historicalSnapshotExpected(`crossfire-${format}`,digest);
    assert.equal(createHash("sha256").update(JSON.stringify(m)).digest("hex"),expected);
  }
});

test("a burst attributes the move selection to its actual press and keeps the bids off the wire",()=>{
  for(const slot of [0,1]) {
    const m=createMatch({format:"brawl",seed:45}),log=observeDecisions(m);
    m.players[0].x=-.5;m.players[1].x=.5;
    for(let t=0;t<190;t++)step(m,{[slot]:t<4?{act:t%2?"kick":"punch"}:{},[1-slot]:{guard:true}});
    assert.equal(log.length,4);
    for(const row of log) {
      assert.equal(row.status,"started");
      assert.ok(row.options.some(option=>option.id===row.move));
      assert.ok(row.options.every(option=>(moves[option.id].animationKey==="kick")===(row.act==="kick")));
    }
    assert.ok(!JSON.stringify(packFrame(m)).includes('"bid"'));
  }
});

test("an extra step remains a separate decision and preserves the initiating strike's result",()=>{
  const m=createMatch({seed:4}),log=observeDecisions(m),[a,b]=m.players;
  a.hype=90;a.x=-.56;b.x=.56;
  for(let t=0;t<155;t++)step(m,{0:t===0||t===10?action:{},1:{}});
  assert.equal(log[0].outcome,"hit");
  assert.equal(log[1].status,"committed");
  assert.equal(log[1].reason,"pursuit");
  assert.equal(log[1].outcome,undefined);
});

test("a tired CPU closes space before striking without delaying a manual command",()=>{
  for(const slot of [0,1])for(const role of ["tired","fresh","human"]) {
    const m=createMatch({rules:29,format:"brawl",seed:88,venue:"yard",difficulty:"hard"});
    const a=m.players[slot],p=m.players[1-slot];
    m.players[0].x=-.64;m.players[1].x=.64;
    a.hype=100;a.stamina=16;p.stamina=role==="fresh"?30:9;
    const inputs={[1-slot]:{}};
    if(role==="human")inputs[slot]={act:"punch"};
    step(m,inputs);
    if(role!=="tired") {
      assert.equal(a.mode,"attack");
      continue;
    }
    assert.equal(a.mode,"ready");
    assert.ok(a.aiUntil<=m.tick+4);
    assert.ok(Math.abs(a.x)<.64);
    for(let i=1;i<24 && a.mode==="ready";i++)step(m,inputs);
    assert.equal(a.mode,"attack");
  }
});
