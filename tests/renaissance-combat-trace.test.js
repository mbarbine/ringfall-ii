// Join native authority decisions, event timing, rendered and missing evidence.
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,currentRules,step} from "../src/simulation.js";
import {createCombatTrace} from "../src/combat-trace.js";
import {publicFrame} from "../src/broadcast.js";
import {roomMotionView} from "../src/room-input-readout.js";
import {inputCaption} from "../src/input-feedback.js";
import {recentInputSequence} from "../src/input-readout.js";
import {tracedPlayer} from "./helpers/combat-trace-fixture.js";

const local=()=>createMatch({rules:currentRules,ids:["chad","dale"],closeStart:true,seed:77});
function capture(trace,seat,pressId,act="punch",tick=0){
  const edge={act,pressId,status:"captured",at:tick*1000/60};
  trace.capture(edge,"keyboard",seat,tick,edge.at);
  trace.capture({...edge,status:"dispatched",queueMs:1},undefined,seat,tick,edge.at+1);
}
function until(m,journey,predicate,n=90){
  for(let i=0;i<n&&!predicate();i++)journey.advance();
  assert.ok(predicate(),"expected transition at "+m.tick+" ticks");
}

for(const slot of [0,1]){
  test("seat "+slot+" keeps the original hold through a pressure beat and observes reciprocal release",()=>{
    const m=local(),j=tracedPlayer(m,slot),f=m.players[slot],p=m.players[1-slot];
    j.advance({act:"grapple"});
    until(m,j,()=>m.tick>=f.gripReadyAt);
    j.advance({act:"dodge"});
    until(m,j,()=>f.age>=19&&m.tick>=(f.gripReadyAt??0));
    j.advance({act:"action",guard:true});
    until(m,j,()=>m.lock?.owner===slot,30);
    const early=j.advance({act:"action"});
    assert.equal(inputCaption(f,m.tick),"Watch the beat");
    until(m,j,()=>m.lock.age===19);
    const valid=j.advance({act:"action"});
    assert.equal(inputCaption(f,m.tick),"Pressure timed");
    const repeated=j.advance({act:"action"});
    assert.equal(inputCaption(f,m.tick),"Wait for the next beat");
    until(m,j,()=>!m.lock,252);
    const report=j.trace.report();
    assert.equal(report.locks.length,1);
    const lock=report.locks[0];
    assert.equal(lock.owner,slot);assert.equal(lock.defender,1-slot);
    assert.equal(lock.fault,null);assert.equal(lock.release.tick,m.tick);
    assert.ok(lock.release.tick-lock.tick<=252);
    assert.notEqual(f.mode,"lock");assert.notEqual(p.mode,"trapped");
    const control=id=>report.rows.find(row=>row.pressId===id);
    assert.equal(control(early).decision.reason,"timing");
    assert.equal(control(valid).decision.effect,"Pressure timed");
    assert.equal(control(valid).start,undefined);
    assert.equal(control(repeated).decision.reason,"beat-taken");
    const pressure=j.audit.report().rows.find(r=>r.pressId===valid);
    assert.deepEqual([pressure.kind,pressure.frames,pressure.motion],["beat",0,0]);
  });

  test("seat "+slot+" cannot report an escape tap as a newly started Punch",()=>{
    const m=local(),j=tracedPlayer(m,slot),f=m.players[slot];
    j.advance({},{act:"grapple",pressId:1});
    assert.equal(f.mode,"held");
    const id=j.advance({act:"punch"});
    const reported=j.trace.report().rows.find(r=>r.pressId===id);
    assert.equal(reported.decision.effect,"Escape effort");
    assert.equal(reported.start,undefined);assert.deepEqual(reported.results,[]);
    assert.match(inputCaption(f,m.tick),/^Escape effort · 1\//);
    assert.equal(recentInputSequence(j.input.recentCaptures(f),m.tick*1000/60)," · Last taps: Punch → Escape effort");
    assert.equal(j.audit.report().rows[0].kind,"effort");
    assert.equal(j.audit.report().invalid,0);
  });

  test("seat "+slot+" a release choice cannot steal an existing throw pose or claim a punch",()=>{
    const m=createMatch({rules:currentRules,ids:["chad","dale"],closeStart:true,seed:424}),j=tracedPlayer(m,slot);
    j.advance({act:"slam",z:-1});
    until(m,j,()=>m.tick===9);
    const choice=j.advance({act:"punch"});
    const choiceRow=j.trace.report().rows.find(r=>r.pressId===choice);
    assert.equal(choiceRow.decision.effect,"Release chosen");
    assert.equal(choiceRow.start,undefined);
    assert.equal(inputCaption(m.players[slot],m.tick),"Release chosen");
    const audit=j.audit.report();
    assert.equal(audit.rows.find(r=>r.pressId===choice).kind,"adjustment");
    assert.equal(audit.invalid,0);
    const locked=j.advance({act:"kick"});
    assert.equal(j.trace.report().rows.find(r=>r.pressId===locked).decision.reason,"choice-locked");
  });

  test("seat "+slot+" only its own admitted, bounded projection can join a room action",()=>{
    const m=createMatch({rules:currentRules,mode:"online",ids:["holly_claw","dale"],seed:17});
    const trace=createCombatTrace();
    capture(trace,slot,1);
    for(let tick=1;tick<=40;tick++){
      step(m,{[slot]:tick===1?{act:"punch",pressId:1}:{},[1-slot]:tick===1?{act:"kick",pressId:1}:{}});
      const own=structuredClone(publicFrame(m,slot)),foreign=publicFrame(m,1-slot);
      const receipt=own.players[slot].inputReceipts[0];
      Object.assign(receipt,{target:1-slot,ticket:"private",beats:[1,2],command:{x:1},name:"private"});
      const view=roomMotionView(own,slot),now=tick*1000/60;
      trace.authority(foreign,slot,now,view);
      if(tick===1)assert.equal(trace.report().rows[0].start,undefined);
      trace.authority(own,slot,now,view);
      trace.authority(own,slot,now,view);
    }
    const report=trace.report(),row=report.rows[0];
    assert.equal(report.invalid,0);assert.equal(report.room,true);
    assert.equal(row.input.act,"punch");assert.equal(row.decision.act,"punch");
    assert.equal(row.results.length,1);assert.equal(row.results[0].outcome,"short");
    assert.equal(row.end.mode,"ready");assert.equal(report.rows.length,1);
    assert.doesNotMatch(JSON.stringify(report),/private|ticket|seed|holly_claw|dale|command|beats|target|defender|reaction|geometry|hpLoss|kick/i);
  });
}

test("timed escape modifies the meter, without inventing an articulated Grab",()=>{
  const m=createMatch({rules:currentRules,mode:"training",drill:"iron",ids:["chad","dale"]});
  const j=tracedPlayer(m,m.lock.defender);
  until(m,j,()=>m.lock.age===19);
  j.advance({act:"grapple"});
  const {rows,invalid}=j.audit.report();
  assert.equal(invalid,0);
  assert.deepEqual([rows[0].kind,rows[0].frames],["beat",0]);
  assert.equal(j.trace.report().rows[0].decision.effect,"Escape timed");
});

test("invalid future receipt, foreign result and stale pose cannot attest a hit",()=>{
  const m=local(),trace=createCombatTrace();
  capture(trace,0,1);
  step(m,{0:{act:"punch",pressId:1},1:{}});
  const future=structuredClone(m);
  Object.assign(future.players[0].inputReceipts[0],{seq:98,tick:m.tick+1});
  trace.authority(future,0,20);
  assert.equal(trace.report().rows[0].start,undefined);
  trace.authority(m,0,21);
  const stale=structuredClone(m);stale.players[0].actionPressId=2;
  trace.frame(stale,[],{frames:2,motion:1,peak:1},25);
  const foreign=structuredClone(m);
  foreign.events=[{n:1,t:1,attacker:1,defender:0,outcome:"hit",move:"jab"}];
  trace.authority(foreign,0,26);
  trace.hud(1,"hit",true,26);trace.audio(1,4,2,26);
  const {rows,invalid}=trace.report();
  assert.equal(invalid,1);assert.equal(rows[0].start.instance,m.players[0].actionInstance);
  assert.deepEqual(rows[0].results,[]);assert.equal(rows[0].presentation,undefined);
});

test("real displayed event identifiers join once, and missing presentation remains explicit",()=>{
  const m=local(),j=tracedPlayer(m,0);
  j.advance({act:"punch"});
  until(m,j,()=>m.events.some(e=>e.attacker===0&&e.outcome));
  const e=m.events.find(e=>e.attacker===0&&e.outcome);
  const at=m.tick*1000/60,trace=j.trace;
  trace.hud(e.n+1,"hit",true,at);
  trace.audio(e.n+1,1.5,2,at);
  assert.equal(trace.report().rows[0].results[0].hud,null);
  trace.hud(e.n,e.outcome,true,at+2);
  trace.audio(e.n,1.605,3,at+2);
  trace.hud(e.n,"block",false,at+18);
  const first=trace.report().rows[0].results[0];
  assert.deepEqual(first.hud,{outcome:e.outcome,visible:true,atMs:at+2});
  assert.deepEqual(first.audio,{voices:3,cueAt:1.605,atMs:at+2});
  assert.equal(first.pose,null);
  first.audio.voices=300;
  assert.equal(trace.report().rows[0].results[0].audio.voices,3);
});

test("eviction, reset and a late cancellation cannot resurrect a prior card",()=>{
  for(const limit of [0,-1,1.5,1025,Infinity])assert.throws(()=>createCombatTrace(limit),RangeError);
  const trace=createCombatTrace(3);
  for(let id=1;id<=10;id++)capture(trace,0,id,"kick",id);
  const before=trace.report();
  assert.deepEqual(before.rows.map(r=>r.pressId),[8,9,10]);assert.equal(before.evicted,7);
  trace.reset();
  trace.capture({pressId:10,act:"kick",status:"canceled",reason:"input-reset",at:0},undefined,1,0,100);
  assert.deepEqual(trace.report().rows,[]);
  capture(trace,1,1);
  const after=trace.report();
  assert.equal(after.card,before.card+1);assert.equal(after.seat,1);
  assert.equal(after.evicted,0);assert.deepEqual(after.locks,[]);
});

test("wrong instance, wrong press and wrong defender cannot certify contact even on the same move",()=>{
  for(const conflict of [{actionInstance:998},{actionPressId:2},{defender:0},{defender:3}]){
    const m=local(),trace=createCombatTrace();
    capture(trace,0,1);
    step(m,{0:{act:"punch",pressId:1},1:{}});
    trace.authority(m,0,17);
    const f=m.players[0],n=m.serial+1;
    m.events.push({n,t:m.tick,type:"punch",attacker:0,defender:1,outcome:"hit",move:f.action,...conflict});
    trace.authority(m,0,18);
    const result=trace.report();
    assert.equal(result.invalid,1);
    assert.deepEqual(result.rows[0].results,[]);
    assert.equal(trace.needsHud(n),false);
  }
});

test("only finite advancing submissions from the admitted pose enter latency samples",()=>{
  const m=local(),trace=createCombatTrace();
  capture(trace,0,1);
  step(m,{0:{act:"punch",pressId:1},1:{}});
  trace.authority(m,0,20);
  trace.frame({...m,viewer:1},[],{frames:1,peak:0,motion:0},21);
  trace.frame(m,[],{frames:1,peak:NaN,motion:1},22);
  trace.frame(m,[],{frames:0,peak:0,motion:0},23);
  assert.equal(trace.report().presentationSamples,0);
  trace.frame({...m,viewer:null},[],{frames:1,peak:0,motion:0},24);
  trace.frame(m,[],{frames:1,peak:.7,motion:.7},30);
  const report=trace.report();
  assert.equal(report.invalid,3);
  assert.equal(report.startSamples,1);assert.equal(report.presentationSamples,1);
  assert.equal(report.inputToObservedStartP95Ms,20);
  assert.equal(report.observedStartToPresentationP95Ms,4);
  assert.equal(report.rows[0].presentation.firstMotion,undefined);
});

test("room rig projection suppresses the release lane, pending move, partner and extra choice fields",()=>{
  const m=local(),frame=structuredClone(publicFrame(m,1));
  const own=frame.players[1];
  own.inputReceipts=[
    {seq:1,pressId:1,tick:0,status:"queued",act:"slam",move:"secret",target:0,command:{x:1}},
    {seq:2,pressId:2,tick:0,status:"started",act:"kick",move:"drive",reason:"release-choice",actionInstance:1,
      target:0,beats:[1],age:7,beat:0,details:{answer:"drive"}}
  ];
  assert.deepEqual(roomMotionView(frame,1),{inputReceipts:[
    {seq:1,pressId:1,tick:0,status:"queued",act:"slam"},
    {seq:2,pressId:2,tick:0,status:"started",act:"kick",reason:"release-choice",actionInstance:1}
  ]});
  assert.equal(roomMotionView(frame,0),undefined);
});
