// tests/crowd-personality.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step} from "../src/simulation.js";
import {crowdAttention,fanResponse,crowdHeat,crowdCueLimit,crowdHistoryLimit} from "../src/crowd.js";
import {crowdIdentity,applyFanEmotion} from "../src/crowd-personality.js";
import {terracePose} from "../src/terrace.js";

const scene=(events,tick=130)=>({version:39,tick,options:{seed:739},
  players:[{slot:0,x:-.5,z:0,mode:"ready"},{slot:1,x:.5,z:0,mode:"ready"}],events});
const event=(type,extra={})=>({type,t:100,n:1,slot:0,target:1,x:0,z:0,...extra});
const seat=favorite=>({x:0,z:2,row:0,fan:{...crowdIdentity(739,21,2,{x:0,z:2}),favorite}});
const response=(m,favorite)=>fanResponse(crowdAttention(m),seat(favorite),1.3);
const pose=read=>applyFanEmotion(terracePose(3,1.3,.2,.3,.1,0,0,false,{},read),read);
const frozen=value=>{
  if(value && typeof value==="object" && !Object.isFrozen(value)){
    Object.freeze(value);for(const child of Object.values(value))frozen(child);
  }
  return value;
};

test("booking identities retain section allegiance and personal variation across rematches",()=>{
  const seats=Array.from({length:48},(_,i)=>({x:-9,z:(i%12)-6,row:Math.floor(i/12)}));
  const a=seats.map((s,i)=>crowdIdentity(739,i,2,s));
  assert.deepEqual(a,seats.map((s,i)=>crowdIdentity(739,i,2,s)));
  assert.notDeepEqual(a,seats.map((s,i)=>crowdIdentity(740,i,2,s)));
  assert.equal(new Set(a.map(f=>f.section)).size,1);
  assert.equal(new Set(a.map(f=>f.favorite)).size,2,"sections retain dissenting fans");
  assert.ok(Math.max(...[0,1].map(f=>a.filter(v=>v.favorite===f).length))>30);
  assert.ok(new Set(a.map(f=>f.phase)).size>40);
  assert.ok(a.every(f=>Number.isFinite(f.loyalty) && f.energy>0 && f.patience>0));
});

test("a near fall splits relief and disbelief while an official count splits counting and worry",()=>{
  const m=scene([event("near-fall",{slot:1,target:0})]);
  const relieved=response(m,1),disbelief=response(m,0);
  assert.equal(relieved.mood,"relief");assert.equal(disbelief.mood,"disbelief");
  assert.equal(relieved.cue.supportSlot,1);
  assert.ok(pose(disbelief).leftElbow>pose(relieved).leftElbow);
  assert.ok(pose(disbelief).lean<pose(relieved).lean);
  m.events=[event("count")];
  assert.equal(response(m,0).mood,"count");assert.equal(response(m,1).mood,"worry");
});

test("misses and blocks have lower heat and never claim a clean landing",()=>{
  const hit=event("kick",{outcome:"hit"}),miss={...hit,outcome:"miss"},block={...hit,outcome:"block"};
  assert.ok(crowdHeat([hit],100)>crowdHeat([block],100));
  assert.ok(crowdHeat([block],100)>crowdHeat([miss],100));
  const m=scene([miss]);
  assert.equal(response(m,0).kind,"miss");assert.equal(response(m,0).mood,"frustration");
  assert.equal(response(m,1).mood,"relief");
  m.events=[event("dive-hit",{contact:{kind:"aerial",outcome:"block"}})];
  assert.equal(response(m,1).kind,"block");assert.equal(response(m,1).mood,"applaud");
  m.events=[event("block",{slot:1,target:0})];
  assert.equal(response(m,1).mood,"applaud","a guard-only gear receipt still belongs to its defender");
});

test("observed repetition settles the crowd and a pressure reversal earns a comeback",()=>{
  const repeated=Array.from({length:5},(_,i)=>event("signature",{t:20+i*40,n:i,move:"signature_chad",outcome:"hit"}));
  const m=scene(repeated,200),before=structuredClone(m);
  const frame=crowdAttention(m);
  assert.ok(frame.cues[0].novelty<frame.cues.at(-1).novelty);
  assert.ok(frame.cues[0].power<frame.cues.at(-1).power);
  m.events.push(event("reversal",{t:215,n:6,slot:1,target:0}));m.tick=245;
  const comeback=response(m,1);
  assert.equal(comeback.mood,"rally");assert.ok(comeback.comeback>.5);
  m.events.at(-1).outcome="miss";
  assert.equal(response(m,1).comeback,0,"a failed reply cannot be sold as a comeback");
  assert.deepEqual(before.events,repeated.slice(0,5));
});

test("a far earlier cue cannot reorder a closer follow-up's refractory period",()=>{
  const frame={rules:39,tick:152,anticipation:0,cues:[
    {t:110,n:2,kind:"strike",power:.4,x:0,z:0},
    {t:100,n:1,kind:"strike",power:.2,x:20,z:0}
  ]};
  const out={};
  for(let i=0;i<5;i++)assert.equal(fanResponse(frame,{x:0,z:0,row:0},0,out).event,2);
  assert.deepEqual(frame.cues.map(c=>c.n),[2,1],"the shared event order is immutable");
});

test("a future winner and future impacts cannot leak into an earlier replay frame",()=>{
  const m=scene([],80),plain=crowdAttention(m);
  m.result={winner:0,tick:200};m.events.push(event("signature"));
  assert.deepEqual(crowdAttention(m),plain);
  assert.equal(response(m,0).celebrate,0);
  m.tick=235;
  assert.equal(response(m,0).mood,"celebrate");assert.equal(response(m,1).mood,"respect");
  assert.ok(response(m,0).celebrate>response(m,1).celebrate);
});

test("cold seeks and warm seeks rebuild the same bounded personal responses",()=>{
  const m=scene(Array.from({length:10000},(_,i)=>event(i%4?"punch":"reversal",{
    t:i,n:i,slot:i%2,target:1-i%2,outcome:i%4?"hit":undefined,move:i%3?"jab":"hook"})),10020);
  const before=structuredClone(m),scratch={},read={};
  const first=structuredClone(fanResponse(crowdAttention(m,scratch),seat(0),1.3,read));
  assert.ok(scratch.cues.length<=crowdCueLimit);assert.ok(scratch.inspected<=crowdHistoryLimit);
  fanResponse(crowdAttention({...m,tick:20},scratch),seat(0),1.3,read);
  assert.deepEqual(fanResponse(crowdAttention(m,scratch),seat(0),1.3,read),first);
  assert.deepEqual(fanResponse(crowdAttention(m),seat(0),1.3),first);
  assert.deepEqual(m,before);
});

test("rewinding a complete event history preserves the observed comeback and personal reaction",()=>{
  const observed=Array.from({length:5},(_,i)=>event("signature",{
    t:20+i*40,n:i,move:"signature_chad",outcome:"hit"}));
  observed.push(event("reversal",{t:215,n:5,slot:1,target:0}));
  const future=Array.from({length:300},(_,i)=>event("punch",{
    t:300+i,n:6+i,slot:i%2,target:1-i%2,outcome:"hit"}));
  const m=scene([...observed,...future],245),before=structuredClone(m);
  const expected=crowdAttention(scene(observed,245)),scratch={},read={};
  assert.ok(expected.cues[0].comeback>.5);
  assert.deepEqual(crowdAttention(frozen(m),scratch),expected,
    "future stored events must not consume the observed reaction window");
  const personal=fanResponse(expected,seat(1),1.3);
  fanResponse(crowdAttention({...m,tick:580},scratch),seat(1),1.3,read);
  assert.deepEqual(fanResponse(crowdAttention(m,scratch),seat(1),1.3,read),personal);
  assert.deepEqual(m,before,"presentation must not trim or amend the event recording");
});

test("an early full-history seek remains bounded and includes every same-tick receipt",()=>{
  const events=Array.from({length:40000},(_,i)=>event("punch",{
    t:Math.floor(i/2),n:i,slot:i%2,target:1-i%2,outcome:"hit"}));
  let reads=0;
  const history=new Proxy(events,{get(target,key,receiver){
    if(typeof key==="string" && /^\d+$/.test(key))reads++;
    return Reflect.get(target,key,receiver);
  }});
  const m=scene(history,200),frame=crowdAttention(m);
  assert.deepEqual(frame,crowdAttention(scene(events.slice(0,402),200)));
  assert.deepEqual(frame.cues.slice(0,2).map(c=>c.n),[401,400]);
  assert.ok(reads<512,"seeking must not walk thousands of future receipts per spectator frame");
  assert.equal(crowdAttention({...m,tick:-1}).cues.length,0);
});

test("combined personal reactions stay within joint limits and reduced motion holds its pose",()=>{
  for(const type of ["near-fall","count","throw","reversal","block","dive-miss","gear-hit"])
    for(const favorite of [0,1])for(const t of [112,125,160]) {
      const read=response(scene([event(type)],t),favorite),gesture=pose(read);
      assert.ok(Object.values(gesture).every(Number.isFinite));
      assert.ok(gesture.leftElbow<=2 && gesture.rightElbow<=2);
      assert.ok(gesture.leftForward<=2.75 && gesture.rightForward<=2.75);
      assert.ok(gesture.lean>=-.48 && gesture.lean<=.44 && gesture.crouch<=.24);
      const still=terracePose(0,1.3,.2,.3,.1,0,0,true);
      assert.deepEqual(applyFanEmotion({...still},read,1,true),still);
    }
});

test("native hit and guard receipts retain the correct crowd allegiance without touching authority",()=>{
  for(const guard of [false,true]) {
    const m=createMatch({rules:39,ids:["chad","dale"],opening:"pocket",closeStart:true,seed:739});
    const control=structuredClone(m),frame={},read={};
    for(let tick=0;tick<58;tick++) {
      const inputs=[tick===12?{act:"kick",pressId:1}:{},{guard}];
      step(m,inputs);step(control,structuredClone(inputs));
      for(const favorite of [0,1])fanResponse(crowdAttention(frozen(structuredClone(m)),frame),seat(favorite),1.3,read);
    }
    assert.deepEqual(m,control);
    const receipt=m.events.find(e=>e.outcome===(guard?"block":"hit"));
    assert.ok(receipt);assert.equal(receipt.attacker,0);assert.equal(receipt.defender,1);
    const fan=response(m,guard?1:0);
    assert.equal(fan.support,true);assert.equal(fan.cue.supportSlot,guard?1:0);
    assert.equal(fan.kind,guard?"block":"strike");assert.equal(fan.mood,"applaud");
  }
});

test("tag teammates share support while the same slots remain rivals in a battle royal",()=>{
  const m=scene([event("kick",{outcome:"hit"})]);
  m.players.push({slot:2,x:-3,z:0,mode:"ready"},{slot:3,x:3,z:0,mode:"ready"});
  m.options.mode="tag";
  assert.equal(response(m,2).mood,"applaud");assert.equal(response(m,2).support,true);
  assert.equal(response(m,3).mood,"worry");assert.equal(response(m,3).support,false);
  m.events=[event("near-fall",{slot:1,target:0})];
  assert.equal(response(m,3).mood,"relief");assert.equal(response(m,2).mood,"disbelief");
  m.events=[event("block",{slot:1,target:0,attacker:0,defender:1,outcome:"block"})];
  assert.equal(response(m,3).mood,"applaud");assert.equal(response(m,2).mood,"frustration");
  m.options.mode="royale";
  assert.equal(response(m,2).support,false);assert.equal(response(m,3).support,false);
  assert.equal(response(m,2).mood,"respect");assert.equal(response(m,3).mood,"respect");
});

test("native tag knockouts celebrate the winning team and royale eliminations retain individual ownership",()=>{
  for(const mode of ["tag","royale"]) {
    const m=createMatch({rules:39,mode,ids:["chad","dale","mondo","thomas"],seed:739});
    const [a,b,c,d]=m.players;
    Object.assign(a,{x:-.55,z:0,angle:Math.PI/2});
    Object.assign(b,{x:.55,z:0,angle:-Math.PI/2,hp:1,poise:1});
    Object.assign(c,{x:-3,z:-3});Object.assign(d,{x:3,z:3});
    const control=structuredClone(m);
    for(let tick=0;tick<65;tick++) {
      const inputs=[tick===12?{act:"kick",pressId:1}:{},{},{},{}];
      step(m,inputs);step(control,structuredClone(inputs));
      for(const favorite of [0,1,2,3])response(m,favorite);
    }
    assert.deepEqual(m,control);
    if(mode==="tag") {
      assert.deepEqual(m.result,{winner:0,method:"Knockout",tick:24,team:0});
      const shown={...m,tick:m.result.tick+30};
      for(const favorite of [0,2]){
        assert.equal(response(shown,favorite).mood,"celebrate");
        assert.equal(response(shown,favorite).support,true);
      }
      for(const favorite of [1,3])assert.equal(response(shown,favorite).mood,"respect");
    } else {
      const elimination=m.events.find(e=>e.type==="elimination");
      assert.ok(elimination);assert.equal(elimination.slot,0);assert.equal(elimination.target,1);
      assert.equal(m.result,null);assert.equal(m.players[1].eliminated,true);
      assert.equal(response(m,0).cue.supportSlot,0);assert.equal(response(m,0).mood,"applaud");
      assert.equal(response(m,1).cue.opposedSlot,1);assert.equal(response(m,1).mood,"worry");
      assert.equal(response(m,2).support,false);assert.equal(response(m,2).mood,"gasp");
    }
  }
});
