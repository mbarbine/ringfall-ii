// tests/rules32-compatibility.test.js
// Exercise published Roughhouse through public dispatch rather than rebuilding its state.
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {createMatch,step,bot,nearest,partnerSpot,canCover,cleanInput,currentRules} from "../src/simulation.js";
import {packFrame,readFrame,sampleFrame,Highlight} from "../src/broadcast.js";
import {observeDecisions} from "../src/exchange-read.js";
import {contextualChoice} from "../src/context-command.js";
import {guidance,parryAdvice} from "../src/controls.js";
import * as published from "../src/legacy/rules32/src/simulation.js";
import * as codec from "../src/legacy/rules32/src/broadcast.js";
import * as advice from "../src/legacy/rules32/src/controls.js";
import {contextualChoice as publishedChoice} from "../src/legacy/rules32/src/context-command.js";
import {observeDecisions as publishedDecisions} from "../src/legacy/rules32/src/exchange-read.js";

test("public0.33 rules32 archive matches its full source and UI dependency fingerprint",async()=>{
  const base=new URL("../src/legacy/rules32/",import.meta.url);
  const manifest=JSON.parse(await readFile(new URL("manifest.json",base),"utf8"));
  assert.equal(manifest.deployedMerge,"fd0824015e693bcae0966f6e1945de3baa1d7d63");
  assert.equal(manifest.sourceTree,"325ce96744dbd7cbf849e87fa7abfba50ae6872c");
  assert.equal(manifest.files.length,124);
  assert.equal(manifest.entries.callPad,"src/call-pad.js");
  const fingerprint=createHash("sha256");let bytes=0;
  for(const entry of manifest.files) {
    const data=await readFile(new URL(entry.path,base));
    const sha=createHash("sha256").update(data).digest("hex");
    assert.equal(data.length,entry.bytes,entry.path);
    assert.equal(sha,entry.sha256,entry.path);
    assert.equal(createHash("sha1").update("blob "+data.length+"\0").update(data).digest("hex"),entry.gitBlob,entry.path);
    fingerprint.update(sha+"  "+entry.path+"\n");bytes+=data.length;
  }
  assert.equal(bytes,1061958);
  assert.equal(bytes,manifest.sourceBytes);
  assert.equal(fingerprint.digest("hex"),"d7000969bd2923fb58e7907f404e0b69e7a66c024255372b42eae85d374a3bae");
  assert.equal(manifest.sourceSHA256,"d7000969bd2923fb58e7907f404e0b69e7a66c024255372b42eae85d374a3bae");
});

const keys={KeyJ:"punch",KeyK:"kick",KeyL:"grapple",KeyO:"action",KeyX:"dodge"};
const dragAndSlam=t=>({0:t<4?{x:-1}:t===7?{act:"drag"}:t>7 && t<37?{x:1}:
  t===37?{act:"slam",z:1}:{},1:{}});

function helpers(actual,expected) {
  for(const f of actual.players) {
    const old=expected.players[f.slot],p=nearest(actual,f),other=published.nearest(expected,old);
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
    assert.deepEqual(a,b);
  }
}

test("rules32 direct strikes, two slams, hauling, ten kicks and CPU cards preserve full authority",()=>{
  assert.equal(currentRules,39);
  assert.equal(createMatch().version,39);
  const cases=[
    {name:"smack-kung",ticks:90,commands:t=>({0:t===6?{act:"smack"}:t===10?{act:"kung",z:-1}:{},1:{}}),
      check:m=>{
        const hit=m.events.filter(e=>e.outcome);
        assert.ok(hit.some(e=>e.move?.endsWith("_slap")));
        assert.ok(hit.some(e=>e.move==="crane_high_kick"));
      }},
    ...[[-1,"eagle_suplex"],[1,"crater_spinebuster"]].map(([z,move])=>({
      name:move,ticks:135,commands:t=>({0:t===7?{act:"slam",z}:{},1:{}}),
      check:m=>assert.ok(m.events.some(e=>e.type==="throw" && e.move===move && e.outcome==="hit"))})),
    {name:"drag-slam",ticks:150,commands:dragAndSlam,
      check:m=>assert.ok(m.events.some(e=>e.type==="throw" && e.move==="crater_spinebuster"))},
    {name:"ten",options:{mode:"training",drill:"ten"},ticks:370,
      commands:t=>({0:t<10?{act:"kick"}:{}}),check:m=>{
        assert.equal(m.players[1].blocks,10);assert.equal(m.result?.method,"Drill complete");
      }},
    ...[17,77].map(seed=>({name:"CPU-"+seed,options:{seed,discipline:seed===17?1:3},ticks:480,
      commands:()=>({}),check:m=>assert.ok(m.events.some(e=>e.outcome))})),
  ];
  for(const fixture of cases) {
    const options={rules:32,ids:["chad","dale"],seed:17,closeStart:true,...fixture.options};
    const actual=createMatch(options),expected=published.createMatch(options);
    const trace=observeDecisions(actual),baseline=publishedDecisions(expected);
    assert.deepEqual(actual,expected,fixture.name+" initial state");
    for(let t=0;t<fixture.ticks && actual.phase==="live";t++) {
      const commands=fixture.commands(t);
      step(actual,structuredClone(commands));published.step(expected,structuredClone(commands));
      assert.deepEqual(actual,expected,fixture.name+" tick "+actual.tick);
      if(t%37===0)helpers(actual,expected);
    }
    fixture.check(actual);
    assert.deepEqual(trace,baseline,fixture.name+" decision observer");
    assert.ok(actual.players.every(f=>f.actionInstance===undefined && f.inputReceipts===undefined));
  }
});

test("rules32 accepts its four direct commands without importing modern press identity or Throw",()=>{
  for(const act of ["punch","kick","headbutt","grapple","action","jump","kung","smack","slam","drag","throw"]) {
    const raw={x:.34,z:-.91,guard:true,run:false,act,pressId:81,neutral:true,paced:true};
    const actual=cleanInput(raw,32);
    assert.deepEqual(actual,published.cleanInput(raw));
    assert.equal(Object.hasOwn(actual,"pressId"),false);
    assert.equal(Object.hasOwn(actual,"neutral"),false);
  }
  for(const act of ["kung","smack","slam","drag"])assert.equal(cleanInput({act},32).act,act);
  assert.equal(cleanInput({act:"throw"},32).act,null);
  assert.equal(cleanInput({act:"throw",pressId:81},39).act,"throw");
});

test("rules32 haul and velocity keep their seventy-field wire, sampling and highlights",()=>{
  const m=createMatch({rules:32,closeStart:true,ids:["chad","dale"],seed:17});
  const highlights=new Highlight(),baseline=new codec.Highlight();
  let previous=structuredClone(m),seenHaul=false,seenVelocity=false;
  for(let t=0;t<150;t++) {
    step(m,dragAndSlam(t));highlights.record(m);baseline.record(m);
    if(t%4!==3)continue;
    const packet=packFrame(m,0,undefined,undefined,previous.tick);
    assert.deepEqual(packet,codec.packFrame(m,0,undefined,undefined,previous.tick));
    assert.ok(packet.p.every(row=>row.length===70));
    for(const f of m.players) {
      assert.equal(packet.p[f.slot][66],f.actionStart);
      assert.deepEqual(packet.p[f.slot][67],f.haul);
      assert.equal(packet.p[f.slot][68],f.vx);assert.equal(packet.p[f.slot][69],f.vz);
      seenHaul ||= !!f.haul;seenVelocity ||= Math.hypot(f.vx,f.vz)>.1;
    }
    const wire=JSON.parse(JSON.stringify(packet));
    assert.deepEqual(readFrame(previous,wire),codec.readFrame(previous,wire));
    for(const offset of [.25,1,2.5])
      assert.deepEqual(sampleFrame(previous,m,previous.tick+offset),codec.sampleFrame(previous,m,previous.tick+offset));
    previous=structuredClone(m);
  }
  assert.ok(seenHaul && seenVelocity,"real steering crossed packet boundaries");
  assert.ok(highlights.best);
  assert.deepEqual(highlights.history,baseline.history);
  assert.deepEqual(highlights.best,baseline.best);
  const frames=highlights.best.frames;
  for(let tick=frames[0].tick;tick<=frames.at(-1).tick;tick+=.5)
    assert.deepEqual(highlights.at(tick),baseline.at(tick));
});
