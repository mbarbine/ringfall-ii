// tests/adrenaline-room.test.js
// Verify one recorded policy across host booking, authority and visible replay clocks.
import test from "node:test";
import assert from "node:assert/strict";
import worker,{RingRoom} from "../edge/worker.js";
import {createMatch,step,currentRules} from "../src/simulation.js";
import {adrenalineDefaults,adrenalineStatus,normalizeAdrenalineTuning} from "../src/adrenaline.js";
import {staminaCap} from "../src/kinetic-recovery.js";
import {Highlight,packFrame,publicFrame,readFrame,sampleFrame} from "../src/broadcast.js";

const wire=value=>JSON.parse(JSON.stringify(value));
const quiet=[{},{}];
const snapshot=(match,viewer=0)=>wire(publicFrame(match,viewer));
const frame=(match,prior)=>readFrame(prior,wire(packFrame(match,prior.serial,null,null,prior.tick,prior.viewer)));
const boost={...adrenalineDefaults,triggerWindowSeconds:0,durationSeconds:1};
function vulnerable(slot=0) {
  const match=createMatch({mode:"online",ids:["chad","dale"],seed:47,adrenaline:boost});
  match.players[slot].hp=25;match.players[slot].stamina=10;
  match.players[1-slot].hp=50;
  return match;
}
function roomFixture(card) {
  const data=new Map(card?[["card",structuredClone(card)]]:[]);
  const room=new RingRoom({storage:{get:async key=>data.get(key),
    put:async(key,value)=>data.set(key,structuredClone(value)),setAlarm:async()=>{}}},{});
  return {room,data};
}

test("private-room creation records canonical host tuning without private runtime state",async()=>{
  const setups=[];
  const env={
    LADDER:{idFromName:name=>name,get:()=>({fetch:async()=>Response.json({accepted:true})})},
    RING:{idFromName:name=>name,get:()=>({fetch:async(url,options)=>{
      setups.push(JSON.parse(options.body));return Response.json({ready:true});
    }})},
  };
  for(const raw of [{...boost,durationSeconds:900,reserve:999,used:true,slot:1},
    {...boost,enabled:false},{version:99},undefined]) {
    const response=await worker.fetch(new Request("https://ring/api/rooms",{
      method:"POST",headers:{origin:"https://ring","content-type":"application/json",
        "x-ringfall-rules":String(currentRules)},
      body:JSON.stringify({mode:"online",venue:"dome",ids:["chad","dale"],adrenaline:raw}),
    }),env);
    assert.equal(response.status,201);
    const card=setups.at(-1),expected=normalizeAdrenalineTuning(raw);
    if(expected)assert.deepEqual(card.adrenaline,expected);
    else assert.equal(Object.hasOwn(card,"adrenaline"),false);
    assert.equal(card.adrenaline?.reserve,undefined);
    assert.equal(card.adrenaline?.used,undefined);
  }
});

test("two- and four-player rooms keep tuning through durable booking and reset the budget only for a rematch",async t=>{
  for(const mode of ["online","tag"]) {
    const {room,data}=roomFixture();
    t.after(()=>clearInterval(room.tickTimer));
    const ids=mode==="tag"?["chad","dale","sonny","mondo"]:["chad","dale"];
    const response=await room.fetch(new Request("https://room/setup",{method:"POST",body:JSON.stringify({
      mode,ids,venue:"dome",host:"host",adrenaline:{...boost,reserve:999,used:true},
    })}));
    assert.equal(response.status,200);
    assert.deepEqual(data.get("card").adrenaline,boost);
    room.card=data.get("card");
    await room.begin();clearInterval(room.tickTimer);
    assert.deepEqual(room.match.options.adrenaline,boost);
    assert.equal(room.match.adrenaline.used,false);
    room.match.players[0].hp=25;room.match.players[0].stamina=0;
    step(room.match,ids.map(()=>({})));
    assert.equal(room.match.adrenaline.used,true);
    const previous=room.match;
    await room.begin();clearInterval(room.tickTimer);
    assert.notEqual(room.match,previous);
    assert.equal(room.match.adrenaline.used,false);
    assert.deepEqual(room.match.options.adrenaline,previous.options.adrenaline);
  }
});

test("persisted unmarked invitations and explicitly disabled rooms never acquire a boost",async t=>{
  for(const rules of [38,currentRules])for(const adrenaline of [undefined,{...boost,enabled:false}]) {
    const {room,data}=roomFixture({rules,ids:["chad","dale"],venue:"dome",host:"host",
      expires:Date.now()+60000,...(adrenaline?{adrenaline}:{})});
    t.after(()=>clearInterval(room.tickTimer));
    room.card=data.get("card");
    await room.begin();clearInterval(room.tickTimer);
    assert.equal(room.match.version,rules);
    assert.equal(Object.hasOwn(room.match,"adrenaline"),false);
    if(!adrenaline || rules<currentRules)assert.equal(Object.hasOwn(room.match.options,"adrenaline"),false);
    else assert.equal(room.match.options.adrenaline.enabled,false);
    if(!adrenaline)assert.equal(Object.hasOwn(data.get("card"),"adrenaline"),false);
  }
});

test("full and compact frames disclose activation, but never a future draw or saved reserve",()=>{
  for(const slot of [0,1]) {
    const match=vulnerable(slot);
    for(const viewer of [0,1,null]) {
      const prior=snapshot(match,viewer),packed=wire(packFrame(match,0,null,null,0,viewer));
      assert.deepEqual(prior.adrenaline,{used:false});
      assert.deepEqual(packed.adrenaline,{used:false});
      assert.equal(packed.p[0].length,91,"the established rules-39 player row stays unchanged");
    }
    step(match,quiet);
    const expected={used:true,slot,startTick:1,endTick:61};
    for(const viewer of [0,1,null]) {
      const full=snapshot(match,viewer),packed=wire(packFrame(match,0,null,null,0,viewer));
      assert.deepEqual(full.adrenaline,expected);
      assert.deepEqual(packed.adrenaline,expected);
      assert.doesNotMatch(JSON.stringify({full,packed}),/eligibleTicks|triggerAfterTicks|"reserve"|"restored"/);
    }
  }
  const historical=createMatch({rules:currentRules});
  assert.equal(Object.hasOwn(publicFrame(historical,0),"adrenaline"),false);
  assert.equal(Object.hasOwn(packFrame(historical),"adrenaline"),false);
});

test("sampled room frames begin and expire immunity at the same authority tick for either seat",()=>{
  for(const slot of [0,1]) {
    const match=vulnerable(slot),before=snapshot(match,slot),initialStamina=before.players[slot].stamina;
    while(match.tick<4)step(match,quiet);
    const after=frame(match,before);
    for(const tick of [.5,1,2.5,4]) {
      const sampled=sampleFrame(before,after,tick),fighter=sampled.players[slot];
      assert.equal(adrenalineStatus(sampled,fighter).active,tick>=1,`activation tick ${tick}`);
      assert.equal(fighter.stamina,tick>=1?staminaCap(fighter):initialStamina);
    }
    while(match.tick<59)step(match,quiet);
    const ending=snapshot(match,slot);
    while(match.tick<64)step(match,quiet);
    const ended=frame(match,ending);
    for(const tick of [60,60.99,61,62,64]) {
      const sampled=sampleFrame(ending,ended,tick),fighter=sampled.players[slot];
      assert.equal(adrenalineStatus(sampled,fighter).active,tick<61,`expiry tick ${tick}`);
      assert.equal(fighter.stamina,tick<61?staminaCap(fighter):ended.players[slot].stamina);
      assert.equal(sampled.adrenaline.used,true);
    }
    const normal=snapshot(match,slot);
    while(match.tick<68)step(match,quiet);
    const next=frame(match,normal),middle=sampleFrame(normal,next,66);
    assert.equal(middle.players[slot].stamina,normal.players[slot].stamina,
      "a spent boost does not change ordinary later reserve sampling");
  }
});

test("highlight history retains both boost boundaries without sharing mutable authority records",()=>{
  const match=vulnerable(),film=new Highlight();
  match.players[0].x=-.55;match.players[1].x=.55;
  film.record(match);
  while(match.tick<70) {
    step(match,match.tick===39?[{}, {act:"punch",pressId:1}]:quiet);
    film.record(match);
  }
  assert.ok(film.best,"the real punch must create a replay highlight");
  const early=film.history.find(row=>row.tick===0),active=film.history.find(row=>row.tick===1),ended=film.history.find(row=>row.tick===61);
  assert.deepEqual(early.adrenaline,{used:false});
  assert.equal(adrenalineStatus(active,active.players[0]).active,true);
  assert.equal(adrenalineStatus(ended,ended.players[0]).active,false);
  assert.equal(film.at(60).adrenaline.endTick,61);
  assert.equal(adrenalineStatus(film.at(60),film.at(60).players[0]).active,true);
  assert.equal(adrenalineStatus(film.at(61),film.at(61).players[0]).active,false);
  const retained=structuredClone(active.adrenaline);
  match.adrenaline.endTick=999;
  assert.deepEqual(active.adrenaline,retained);
  assert.equal(Object.hasOwn(active.adrenaline,"reserve"),false);
});

test("a held ringside pose still receives the boost budget on its real start and end ticks",()=>{
  const match=vulnerable(),prior=snapshot(match);
  step(match,quiet);
  const start=snapshot(match);
  while(match.tick<4)step(match,quiet);
  const next=snapshot(match);
  next.players[0].outside=true;
  const crossing=sampleFrame(prior,next,2);
  assert.equal(crossing.players[0].outside,prior.players[0].outside,"existing boundary pose remains held");
  assert.equal(adrenalineStatus(crossing,crossing.players[0]).active,true);
  assert.equal(crossing.players[0].stamina,staminaCap(crossing.players[0]));
  match.players[0].eliminated=true;
  step(match,quiet);
  const ended=snapshot(match);
  ended.players[0].outside=true;
  const beforeEnd=sampleFrame(start,ended,ended.adrenaline.endTick-.1);
  assert.equal(adrenalineStatus(beforeEnd,beforeEnd.players[0]).active,true);
  assert.equal(beforeEnd.players[0].stamina,staminaCap(beforeEnd.players[0]));
  while(match.tick<8)step(match,quiet);
  const after=snapshot(match);after.players[0].outside=true;
  const atEnd=sampleFrame(start,after,ended.adrenaline.endTick);
  assert.equal(adrenalineStatus(atEnd,atEnd.players[0]).active,false);
  assert.equal(atEnd.players[0].stamina,after.players[0].stamina);
});
