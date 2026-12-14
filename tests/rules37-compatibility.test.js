// tests/rules37-compatibility.test.js
// Published Full Contact commands retain their own state, controls and wire contract.
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {createMatch,step,cleanInput,bot,nearest,partnerSpot,canCover} from "../src/simulation.js";
import {packFrame,readFrame,sampleFrame,Highlight} from "../src/broadcast.js";
import {observeDecisions} from "../src/exchange-read.js";
import {contextualChoice} from "../src/context-command.js";
import {guidance,parryAdvice} from "../src/controls.js";
import * as authority from "../src/legacy/rules37/src/simulation.js";
import * as codec from "../src/legacy/rules37/src/broadcast.js";
import * as read from "../src/legacy/rules37/src/exchange-read.js";
import * as context from "../src/legacy/rules37/src/context-command.js";
import * as advice from "../src/legacy/rules37/src/controls.js";

const card={rules:37,ids:["chad","mondo"],venue:"backstage",seed:7871,contract:"levels",
  format:"brawl",opening:"pocket",closeStart:true};
const keys={KeyJ:"punch",KeyK:"kick",KeyL:"grapple",KeyO:"action",KeyX:"dodge"};

function helperParity(actual,expected) {
  for(const f of actual.players) {
    const g=expected.players[f.slot],p=nearest(actual,f),q=authority.nearest(expected,g);
    assert.equal(p?.slot,q?.slot);
    assert.deepEqual(partnerSpot(actual,f),authority.partnerSpot(expected,g));
    assert.equal(canCover(actual,f,p),authority.canCover(expected,g,q));
    for(const act of ["action","punch","kick","slam"])
      assert.deepEqual(contextualChoice(actual,f,p,{act,guard:false}),
        context.contextualChoice(expected,g,q,{act,guard:false}));
    assert.deepEqual(guidance(actual,f,keys),advice.guidance(expected,g,keys));
    assert.deepEqual(parryAdvice(actual,f,keys,false,{x:0,z:0}),
      advice.parryAdvice(expected,g,keys,false,{x:0,z:0}));
    const a=structuredClone(actual),b=structuredClone(expected);
    assert.deepEqual(bot(a,a.players[f.slot]),authority.bot(b,b.players[f.slot]));
    assert.deepEqual(a,b);
  }
}

function replay(options,command,ticks) {
  const actual=createMatch(options),expected=authority.createMatch(options);
  const trace=observeDecisions(actual),oldTrace=read.observeDecisions(expected);
  const highlights=new Highlight(),oldHighlights=new codec.Highlight();
  let previous=structuredClone(actual);
  assert.deepEqual(actual,expected);
  for(let tick=0;tick<ticks;tick++) {
    const input=command(tick,actual);
    step(actual,structuredClone(input));authority.step(expected,structuredClone(input));
    assert.deepEqual(actual,expected,"published rules37 tick "+actual.tick);
    highlights.record(actual);oldHighlights.record(expected);
    if(tick%37===0)helperParity(actual,expected);
    if(tick%4!==3)continue;
    const packet=packFrame(actual,0,undefined,undefined,previous.tick);
    assert.deepEqual(packet,codec.packFrame(expected,0,undefined,undefined,previous.tick));
    assert.ok(packet.p.every(row=>row.length===72));
    for(const f of actual.players) {
      assert.equal(packet.p[f.slot][66],f.actionStart);
      assert.equal(f.actionInstance,undefined);
      assert.equal(f.inputReceipts,undefined);
    }
    const wire=JSON.parse(JSON.stringify(packet));
    assert.deepEqual(readFrame(previous,wire),codec.readFrame(previous,wire));
    for(const offset of [.25,1,2.5])
      assert.deepEqual(sampleFrame(previous,actual,previous.tick+offset),
        codec.sampleFrame(previous,expected,previous.tick+offset));
    previous=structuredClone(actual);
  }
  assert.deepEqual(trace,oldTrace);
  assert.deepEqual(highlights.history,oldHighlights.history);
  assert.deepEqual(highlights.best,oldHighlights.best);
  if(highlights.best)for(const frame of highlights.best.frames)
    assert.deepEqual(highlights.at(frame.tick),oldHighlights.at(frame.tick));
  return {match:actual,trace};
}

test("public Full Contact rules37 retains the exact authority, Arena and control closure",async()=>{
  const root=new URL("../src/legacy/rules37/",import.meta.url);
  const manifest=JSON.parse(await readFile(new URL("manifest.json",root),"utf8"));
  assert.equal(manifest.deployedMerge,"8c8a608d0cba067fedf053777ce4ca9648055940");
  assert.equal(manifest.sourceTree,"695d4e3963e39019262a9a5c9ddf1b831ab61f68");
  assert.equal(manifest.fileCount,133);
  const digest=createHash("sha256");let bytes=0;
  for(const entry of manifest.files) {
    const data=await readFile(new URL(entry.path,root));
    const sha=createHash("sha256").update(data).digest("hex");
    assert.equal(data.length,entry.bytes,entry.path);
    assert.equal(sha,entry.sha256,entry.path);
    assert.equal(createHash("sha1").update("blob "+data.length+"\0").update(data).digest("hex"),entry.gitBlob,entry.path);
    digest.update(sha+"  "+entry.path+"\n");bytes+=data.length;
  }
  assert.equal(manifest.files.length,133);
  assert.equal(bytes,1133618);assert.equal(manifest.sourceBytes,bytes);
  assert.equal(digest.digest("hex"),"fa3b8081059231b0d51f755410c0215dc95d5a385f854bace9b00edd311c74d7");
  assert.equal(manifest.sourceSHA256,"fa3b8081059231b0d51f755410c0215dc95d5a385f854bace9b00edd311c74d7");
});

test("archived37 three rapid target kicks preserve all levels, outcomes and seventy-two-field packets",()=>{
  for(const discipline of [undefined,0,1,2,3]) {
    const {match}=replay({...card,discipline},tick=>({0:tick<3?{act:"kick"}:{},1:{}}),100);
    assert.deepEqual(match.race.seen[0],["leg","body","head"]);
    assert.equal(match.result.winner,0);
    assert.equal(match.players[0].kicks,3);
  }
  const blocked=replay(card,tick=>({0:tick===0?{act:"kick"}:{},1:{guard:true}}),32).match;
  assert.equal(blocked.race.scores[0],0,"a blocked real kick cannot fill a target");
  assert.ok(blocked.events.some(event=>event.attacker===0 && event.outcome==="block"));
});

test("archived37 immediate front-tie knees keep each real press in both seats without a throw",()=>{
  for(const seat of [0,1])for(const count of [1,5]) {
    const {match,trace}=replay({...card,contract:null},tick=>({
      [seat]:tick===0?{act:"grapple"}:tick<=count?{act:"kick"}:{},[1-seat]:{},
    }),191);
    const starts=trace.filter(row=>row.seat===seat && row.act==="kick" && row.status==="started");
    assert.equal(starts.length,count);
    assert.ok(starts.every(row=>row.move.includes("knee")));
    assert.equal(match.players[seat].throws,0);
  }
});

test("archived37 CPU decisions and input normalization remain independent of the repair epoch",()=>{
  for(const act of ["punch","kick","headbutt","grapple","slam","drag","fly","throw"])
    assert.deepEqual(cleanInput({act,x:.34,z:-.91,guard:true,paced:true,pressId:81,neutral:true},37),
      authority.cleanInput({act,x:.34,z:-.91,guard:true,paced:true,pressId:81,neutral:true}));
  for(const seed of [17,77]) {
    const {match}=replay({rules:37,ids:["chad","dale"],seed,closeStart:true,discipline:seed===17?1:3},()=>({}),480);
    assert.ok(match.events.some(event=>event.outcome),"CPU reached a scored exchange");
  }
});
