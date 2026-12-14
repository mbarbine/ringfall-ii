// tests/rules38-compatibility.test.js
// Latest public38 has a changed source graph under one epoch; preserve exactly 05cb6b72.
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {createMatch,step,cleanInput,bot,nearest,partnerSpot,canCover} from "../src/simulation.js";
import {packFrame,readFrame,sampleFrame,Highlight} from "../src/broadcast.js";
import {observeDecisions} from "../src/exchange-read.js";
import {contextualChoice} from "../src/context-command.js";
import {nextCombo} from "../src/call-pad.js";
import {recipesFor} from "../src/impact.js";
import {guidance,parryAdvice} from "../src/controls.js";
import * as authority from "../src/legacy/rules38/src/simulation.js";
import * as codec from "../src/legacy/rules38/src/broadcast.js";
import * as read from "../src/legacy/rules38/src/exchange-read.js";
import * as context from "../src/legacy/rules38/src/context-command.js";
import * as advice from "../src/legacy/rules38/src/controls.js";
import * as calls from "../src/legacy/rules38/src/call-pad.js";
import {rushBook,rushRoute} from "../src/legacy/rules38/src/breakneck.js";
import {releaseHint} from "../src/legacy/rules38/src/breakfall.js";

const card={rules:38,ids:["chad","mondo"],venue:"backstage",seed:7871,contract:"levels",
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
    const recipes=recipesFor(38);
    assert.deepEqual(nextCombo(actual,f,p,recipes),calls.nextCombo(expected,g,q,recipes));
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
    assert.deepEqual(actual,expected,"published rules38 tick "+actual.tick);
    highlights.record(actual);oldHighlights.record(expected);
    if(tick%37===0)helperParity(actual,expected);
    if(tick%4!==3)continue;
    const packet=packFrame(actual,0,undefined,undefined,previous.tick);
    assert.deepEqual(packet,codec.packFrame(expected,0,undefined,undefined,previous.tick));
    assert.ok(packet.p.every(row=>row.length===78));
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

test("public latest Block Party rules38 retains the exact authority, Arena and control closure",async()=>{
  const root=new URL("../src/legacy/rules38/",import.meta.url);
  const manifest=JSON.parse(await readFile(new URL("manifest.json",root),"utf8"));
  assert.equal(manifest.deployedMerge,"05cb6b72ca224acf25be5a36b9a68ca2b68337c7");
  assert.equal(manifest.sourceTree,"40a31a0c8ddb42713fab284d74dcc25e452590b2");
  assert.equal(manifest.fileCount,145);
  assert.equal(manifest.sameEpochBoundary.earlierCommit,"316e4aa34096ea84a584797c0cbc6200548fd65c");
  const digest=createHash("sha256");let bytes=0;
  for(const entry of manifest.files) {
    const data=await readFile(new URL(entry.path,root));
    const sha=createHash("sha256").update(data).digest("hex");
    assert.equal(data.length,entry.bytes,entry.path);
    assert.equal(sha,entry.sha256,entry.path);
    assert.equal(createHash("sha1").update("blob "+data.length+"\0").update(data).digest("hex"),entry.gitBlob,entry.path);
    digest.update(sha+"  "+entry.path+"\n");bytes+=data.length;
  }
  assert.equal(manifest.files.length,145);
  assert.equal(bytes,1241553);assert.equal(manifest.sourceBytes,bytes);
  assert.equal(digest.digest("hex"),"841ee0eab19d41232973b0fa032c9627e2270c22b2bee9b8c12e521e9f76d570");
  assert.equal(manifest.sourceSHA256,"841ee0eab19d41232973b0fa032c9627e2270c22b2bee9b8c12e521e9f76d570");
});

test("archived38 three rapid target kicks preserve all levels, outcomes and seventy-eight-field packets",()=>{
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

test("archived38 immediate front-tie knees keep each real press in both seats without a throw",()=>{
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

test("archived38 CPU decisions and input normalization remain independent of the repair epoch",()=>{
  for(const act of ["punch","kick","headbutt","grapple","slam","drag","fly","throw"])
    assert.deepEqual(cleanInput({act,x:.34,z:-.91,guard:true,paced:true,pressId:81,neutral:true},38),
      authority.cleanInput({act,x:.34,z:-.91,guard:true,paced:true,pressId:81,neutral:true}));
  for(const seed of [17,77]) {
    const {match}=replay({rules:38,ids:["chad","dale"],seed,closeStart:true,discipline:seed===17?1:3},()=>({}),480);
    assert.ok(match.events.some(event=>event.outcome),"CPU reached a scored exchange");
  }
});


// Compare an actual input tape through both dispatch paths at each simulation tick.
function paired(options) {
  const actual=createMatch({rules:38,ids:["chad","mondo"],seed:123,venue:"dome",...options});
  const expected=authority.createMatch(actual.options);
  const history=new Highlight(),historic=new codec.Highlight();
  const play=(input={0:{},1:{}})=>{
    step(actual,structuredClone(input));authority.step(expected,structuredClone(input));
    assert.deepEqual(actual,expected,"rules38 paired tick "+actual.tick);
    const packet=packFrame(actual),oldPacket=codec.packFrame(expected);
    assert.deepEqual(packet,oldPacket);
    assert.ok(packet.p.every(row=>row.length===78));
    history.record(actual);historic.record(expected);
    assert.deepEqual(history.history,historic.history);
    return actual;
  };
  const wire=()=>readFrame(createMatch(actual.options),JSON.parse(JSON.stringify(packFrame(actual))));
  return {actual,expected,play,wire,history,historic};
}

test("canonical38 preserves twenty actual running and airborne rush routes in both seats",()=>{
  const selected=new Set();
  for(const air of [false,true])for(const cross of [0,1])
    for(const act of ["smack","kung","headbutt","fly","special"])for(const seat of [0,1]) {
      const tape=paired(),{actual,expected,play,wire}=tape;
      const f=actual.players[seat],p=actual.players[1-seat],sign=seat?-1:1;
      for(const match of [actual,expected]) {
        match.players[seat].x=-1.4*sign;match.players[1-seat].x=1.4*sign;
      }
      const command=input=>play({[seat]:input,[1-seat]:{}});
      for(let tick=0;tick<14;tick++)command({x:sign,run:true});
      if(air) {
        command({act:"jump",run:true,x:sign});
        for(let tick=0;tick<5;tick++)command({});
      }
      for(const match of [actual,expected])match.players[seat].hype=act==="special"?75:0;
      const input={act:act==="special"?"fly":act,x:(1-cross)*sign,z:cross,run:true};
      const id=rushRoute(actual,f,p,input);
      assert.ok(id,act);selected.add(id);command(input);
      assert.equal(f.action,id);assert.equal(f.hype,0);
      for(let tick=1;tick<rushBook[id][2];tick++) {command({});assert.equal(p.hp,100);}
      command({});
      assert.equal(f.hits,1,id+" contact tick");assert.ok(p.hp<100);
      assert.deepEqual(wire().players[1-seat].damageMap,p.damageMap);
      helperParity(actual,expected);
    }
  assert.deepEqual(selected,new Set(Object.keys(rushBook)));
});

test("canonical38 release packets disclose the sling and answer only on their actual ticks",()=>{
  const {actual,expected,play,wire}=paired();
  for(const match of [actual,expected]) {match.players[0].x=-.5;match.players[1].x=.5;}
  const f=actual.players[0];
  play([{act:"slam"},{}]);play([{act:"punch"},{}]);
  assert.equal(wire().players[0].commit,true);
  while(f.mode==="grip" && actual.tick<50)play();
  const before=wire();
  assert.equal(before.players[0].releaseMove.lane,undefined);
  play();const called=actual.tick;
  assert.equal(releaseHint(wire(),wire().players[1]).call,"sling");
  play();play([{},{act:"punch"}]);
  const after=wire();
  assert.equal(after.players[0].releaseMove.answer,true);
  for(const tick of [called-.01,called,called+1])
    assert.deepEqual(sampleFrame(before,after,tick),codec.sampleFrame(before,after,tick));
  assert.equal(sampleFrame(before,after,called-.01).players[0].releaseMove.lane,undefined);
  assert.equal(sampleFrame(before,after,called).players[0].releaseMove.lane,"sling");
  assert.equal(sampleFrame(before,after,called+1).players[0].releaseMove.escape,undefined);
  assert.ok(after.players[0].releaseMove.escape);
});

test("canonical38 crawl retains recovery and replay fields with each recorded simulation tick",()=>{
  const {actual,expected,play,wire,history,historic}=paired();
  for(const match of [actual,expected])Object.assign(match.players[0],{
    mode:"down",age:31,landed:true,duration:162,x:0,z:0,
  });
  const f=actual.players[0],stamina=f.stamina;
  for(let tick=0;tick<52;tick++)play([{z:1},{}]);
  assert.ok(f.z>.31 && f.z<.9 && f.stamina<stamina);
  assert.equal(f.duration,162);
  assert.deepEqual(wire().players[0].crawl,f.crawl);
  assert.equal(history.history.length,52,"latest05 records every tick at public38");
  assert.equal(history.history.at(-1).players[0].crawl.phase,f.crawl.phase);
  play([{act:"action"},{}]);
  assert.ok(f.wake);assert.equal(f.crawl,undefined);
  assert.deepEqual(history.history,historic.history);
});

test("canonical38 replay pictures retain copied release, crawl and wear decisions after seeking",()=>{
  const {actual,history,historic}=paired();
  const f=actual.players[0];
  Object.assign(f,{
    releaseMove:{start:10,side:1,lane:"sling",at:2,answeredAt:0},
    crawl:{t:11,phase:.2,weight:.5},wire:{t:11,reply:false},wear:[.2,.4],
    guardContact:{t:11,side:1},inside:{t:11,id:"body_hook"},reaction:{t:11,zone:"body"},
  });
  actual.tick=11;history.record(actual);historic.record(actual);
  const picture=structuredClone(history.history[0]);
  f.releaseMove.answeredAt=4;f.crawl.phase=3;f.wire.reply=true;f.wear[0]=.9;
  f.guardContact.side=-1;f.inside.id="short_knee";f.reaction.zone="head";
  assert.deepEqual(history.history[0],picture);
  assert.deepEqual(history.history,historic.history);
});
