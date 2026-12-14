// tests/rules31-compatibility.test.js
// Replay public First Bell authority and packets through the shipped dispatch paths.
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {createMatch,step,bot,nearest,partnerSpot,canCover,cleanInput,currentRules} from "../src/simulation.js";
import {packFrame,readFrame,sampleFrame,Highlight} from "../src/broadcast.js";
import {observeDecisions} from "../src/exchange-read.js";
import {contextualChoice} from "../src/context-command.js";
import {guidance,parryAdvice,runwayAdvice} from "../src/controls.js";
import * as published from "../src/legacy/rules31/src/simulation.js";
import * as codec from "../src/legacy/rules31/src/broadcast.js";
import * as advice from "../src/legacy/rules31/src/controls.js";
import {contextualChoice as publishedChoice} from "../src/legacy/rules31/src/context-command.js";
import {observeDecisions as publishedDecisions} from "../src/legacy/rules31/src/exchange-read.js";

test("public0.32.1 rules31 archive matches its complete immutable source fingerprint",async()=>{
  const base=new URL("../src/legacy/rules31/",import.meta.url);
  const manifest=JSON.parse(await readFile(new URL("manifest.json",base),"utf8"));
  assert.equal(manifest.deployedMerge,"42152da6f77de0442554c8d50f4efe0c04cd6eb9");
  assert.equal(manifest.sourceTree,"56896815c7e5f0f8ef80370560677b67c6f4fc35");
  assert.equal(manifest.files.length,122);
  const fingerprint=createHash("sha256");let bytes=0;
  for(const entry of manifest.files) {
    const data=await readFile(new URL(entry.path,base));
    const sha=createHash("sha256").update(data).digest("hex");
    assert.equal(data.length,entry.bytes,entry.path);
    assert.equal(sha,entry.sha256,entry.path);
    assert.equal(createHash("sha1").update("blob "+data.length+"\0").update(data).digest("hex"),entry.gitBlob,entry.path);
    fingerprint.update(sha+"  "+entry.path+"\n");bytes+=data.length;
  }
  assert.equal(bytes,1043723);
  assert.equal(bytes,manifest.sourceBytes);
  assert.equal(fingerprint.digest("hex"),"0b3963cb97e5bef3475bf3ae234cb396b5584f1f4ec8d4dfc2389ed8a7d2e159");
  assert.equal(manifest.sourceSHA256,"0b3963cb97e5bef3475bf3ae234cb396b5584f1f4ec8d4dfc2389ed8a7d2e159");
});

const catchAndMount=t=>({0:t===0?{act:"jump"}:t===4?{act:"grapple"}:
  t===73?{act:"punch",guard:true}:t>=74 && t<=76?{act:t===75?"kick":"punch"}:{},1:{}});
const keys={KeyJ:"punch",KeyK:"kick",KeyL:"grapple",KeyO:"action",KeyX:"dodge"};

function compareHelpers(actual,expected) {
  for(const f of actual.players) {
    const old=expected.players[f.slot];
    const p=nearest(actual,f),other=published.nearest(expected,old);
    assert.equal(p?.slot,other?.slot);
    assert.deepEqual(partnerSpot(actual,f),published.partnerSpot(expected,old));
    assert.equal(canCover(actual,f,p),published.canCover(expected,old,other));
    assert.deepEqual(contextualChoice(actual,f,p,{act:"action",guard:true}),
      publishedChoice(expected,old,other,{act:"action",guard:true}));
    assert.deepEqual(guidance(actual,f,keys),advice.guidance(expected,old,keys));
    assert.deepEqual(parryAdvice(actual,f,keys,false,{x:0,z:0}),
      advice.parryAdvice(expected,old,keys,false,{x:0,z:0}));
    const a=structuredClone(actual),b=structuredClone(expected);
    assert.deepEqual(bot(a,a.players[f.slot]),published.bot(b,b.players[f.slot]));
    assert.deepEqual(a,b,"public bot state mutation is preserved");
  }
  if(actual.runway)assert.equal(runwayAdvice(actual,actual.players[0],keys,false),
    advice.runwayAdvice(expected,expected.players[0],keys,false));
}

test("rules31 real ten-press, catch-to-mount, headbutt and CPU bouts retain exact authority and advice",()=>{
  assert.equal(createMatch().version,currentRules);
  assert.equal(currentRules,39);
  const cases=[
    {name:"ten",options:{mode:"training",drill:"ten",ids:["chad","dale"],seed:17},ticks:370,
      commands:t=>({0:t<10?{act:"kick"}:{}}),check:m=>{
        assert.equal(m.players[1].blocks,10);assert.equal(m.result?.method,"Drill complete");
      }},
    {name:"catch-mount",options:{closeStart:true,ids:["chad","dale"],seed:77},ticks:195,
      commands:catchAndMount,check:m=>{
        const hits=m.events.filter(e=>e.outcome==="hit");
        assert.equal(hits[0].move,"bell_cutter");assert.equal(hits.length,5);
        assert.equal(hits.at(-1).label,"Thunder Roll");
      }},
    {name:"headbutt",options:{mode:"training",drill:"hardline",seed:17},ticks:86,
      commands:t=>({0:t?{}:{act:"headbutt"}}),check:m=>{
        assert.equal(m.events.find(e=>e.outcome)?.move,"headbutt");
        assert.equal(m.result?.method,"Drill complete");
      }},
    {name:"runway",options:{mode:"training",drill:"runway",seed:77},ticks:120,
      commands:t=>({0:{x:1,run:true,act:t===30?"punch":null}}),
      check:m=>assert.ok(m.players[0].distance>1,"runway advice followed real sprint travel")},
    ...[17,77].map(seed=>({name:"CPU-"+seed,options:{seed,closeStart:true,discipline:seed===17?1:3},
      ticks:480,commands:()=>({}),check:m=>assert.ok(m.events.some(e=>e.outcome),"CPU reached scored exchanges")})),
  ];
  for(const fixture of cases) {
    const options={...fixture.options,rules:31};
    const actual=createMatch(options),expected=published.createMatch(options);
    const trace=observeDecisions(actual),oldTrace=publishedDecisions(expected);
    assert.deepEqual(actual,expected,fixture.name+" initial state");
    for(let t=0;t<fixture.ticks && actual.phase==="live";t++) {
      const commands=fixture.commands(t);
      step(actual,structuredClone(commands));published.step(expected,structuredClone(commands));
      assert.deepEqual(actual,expected,fixture.name+" tick "+actual.tick);
      if(t%37===0)compareHelpers(actual,expected);
    }
    fixture.check(actual);
    assert.deepEqual(trace,oldTrace,fixture.name+" decision observer");
    assert.ok(actual.players.every(f=>f.actionInstance===undefined && f.inputReceipts===undefined));
  }
});

test("rules31 physical commands retain headbutt and paced input without repair-only fields",()=>{
  for(const act of ["punch","kick","headbutt","grapple","action","jump","throw"]) {
    const raw={x:.34,z:-.91,guard:true,run:false,act,pressId:81,neutral:true,paced:true};
    const actual=cleanInput(raw,31);
    assert.deepEqual(actual,published.cleanInput(raw));
    assert.equal(Object.hasOwn(actual,"pressId"),false);
    assert.equal(Object.hasOwn(actual,"neutral"),false);
  }
  assert.equal(cleanInput({act:"headbutt"},31).act,"headbutt");
  assert.equal(cleanInput({act:"throw"},31).act,null);
  assert.equal(cleanInput({act:"throw",pressId:81},39).act,"throw");
});

test("rules31 catch and mount packets preserve row66, interpolation and the original highlight",()=>{
  const m=createMatch({rules:31,closeStart:true,ids:["chad","dale"],seed:77});
  const highlights=new Highlight(),oldHighlights=new codec.Highlight();
  let previous=structuredClone(m),seenFlight=false,seenMount=false,seenAction=false;
  for(let t=0;t<195;t++) {
    step(m,catchAndMount(t));highlights.record(m);oldHighlights.record(m);
    seenFlight ||= !!m.players[0].flight;
    seenMount ||= m.players[0].mode==="mat";
    if(t%4!==3)continue;
    const packet=packFrame(m,0,undefined,undefined,previous.tick);
    assert.deepEqual(packet,codec.packFrame(m,0,undefined,undefined,previous.tick));
    assert.ok(packet.p.every(row=>row.length===67));
    for(const f of m.players) {
      assert.equal(packet.p[f.slot][66],f.actionStart);
      seenAction ||= typeof f.actionStart==="number";
    }
    const wire=JSON.parse(JSON.stringify(packet));
    assert.deepEqual(readFrame(previous,wire),codec.readFrame(previous,wire));
    for(const offset of [.25,1,2.5])
      assert.deepEqual(sampleFrame(previous,m,previous.tick+offset),codec.sampleFrame(previous,m,previous.tick+offset));
    previous=structuredClone(m);
  }
  assert.ok(seenFlight && seenMount && seenAction,"the actual paired paths crossed packet boundaries");
  assert.ok(highlights.best);
  assert.deepEqual(highlights.history,oldHighlights.history);
  assert.deepEqual(highlights.best,oldHighlights.best);
  const frames=highlights.best.frames;
  for(let tick=frames[0].tick;tick<=frames.at(-1).tick;tick+=.5)
    assert.deepEqual(highlights.at(tick),oldHighlights.at(tick));
});
