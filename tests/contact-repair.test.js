// tests/contact-repair.test.js
// PR 15 acceptance cases use the unified receipt, targeting and action-instance contracts.
import {test} from "node:test";
import assert from "node:assert/strict";
import {createMatch,step,currentRules} from "../src/simulation.js";
import {observeDecisions} from "../src/exchange-read.js";
import {packFrame,readFrame,sampleFrame} from "../src/broadcast.js";
import {recipesFor} from "../src/impact.js";
const recipes=recipesFor(currentRules);
import {matchesButton} from "../src/combat-intent.js";
import {FightLab} from "../edge/fight-lab.js";
import worker from "../edge/worker.js";

function pair(seat=0,gap=.93,rules=currentRules) {
  const m=createMatch({seed:404,venue:"dome",rules});
  m.players[0].x=-gap/2;m.players[1].x=gap/2;
  const f=m.players[seat],p=m.players[1-seat];
  const play=(a={},b={})=>step(m,seat?[b,a]:[a,b]);
  return {m,f,p,play};
}

test("five real taps survive recovery, misses, guard and a contested front tie in either seat",()=>{
  for(const seat of [0,1])for(const ticks of [3,6,9,15])for(const act of ["punch","kick"])
    for(const scene of ["recover","recover-block","grip","guarded-grip"]) {
      const grip=scene.includes("grip"),guard=scene==="recover-block";
      const {m,f,p,play}=pair(seat,grip||guard?.98:3.6);
      if(grip)play({act:"grapple"});
      else Object.assign(f,{mode:"stun",age:5,duration:11});
      p.guardHeld=guard;
      const rows=observeDecisions(m),starts=[];
      for(let i=0;i<255;i++){
        play(i%ticks===0 && i/ticks<5?{act,guard:scene==="guarded-grip"}:{},{guard});
        if(f.inside?.t===m.tick || f.mode==="attack" && f.actionStartedAt===m.tick)starts.push(m.tick);
      }
      const label=[seat,ticks,act,scene,starts].join(" ");
      assert.equal(starts.length,5,label);
      assert.equal(f.throws,0,label);
      assert.equal(rows.filter(r=>r.status==="started").length,5,label+JSON.stringify(rows.map(r=>[r.status,r.tick,r.reason])));
      if(grip)assert.equal(f.hits,5,label);
      if(guard)assert.equal(p.blocks,5,label);
    }
});

test("a paid reversal after an inside block cancels every pending inside attack",()=>{
  for(const seat of [0,1]) {
    const {m,f,p,play}=pair(seat);
    play({act:"grapple",pressId:1});
    // Hand settlement and the actual contact frame precede the counter.
    // A block alone keeps legal follow-ups; changing grip ownership cancels them.
    for(let i=0;i<40 && p.blocks===0;i++)
      play(i<5?{act:"punch",guard:true,pressId:i+2}:{},{guard:true});
    assert.equal(p.blocks,1);
    assert.deepEqual(f.pendingPresses.map(row=>row.command.pressId),[3,4,5,6]);
    const stamina=p.stamina;
    play({},{act:"grapple",guard:true,pressId:1});
    assert.equal(stamina-p.stamina,8);
    assert.equal(f.mode,"held");assert.equal(p.mode,"grip");
    assert.equal(f.pendingPresses.length,0);
    assert.deepEqual(f.inputReceipts.filter(row=>row.status==="canceled").map(row=>row.pressId),[3,4,5,6]);
    for(let i=0;i<90;i++)play();
    assert.equal(f.hits,0);
    assert.equal(f.throws,0);
    assert.equal(m.events.filter(e=>e.type==="reversal").length,1);
  }
});

test("equal mutual hooks trade and equal mutual grabs reset without a seat advantage",()=>{
  for(const cmd of [{act:"punch",x:1},{act:"grapple"}]) {
    const {m,play}=pair();
    m.players[1]=structuredClone({...m.players[0],slot:1,x:m.players[1].x,angle:m.players[1].angle});
    play(cmd,cmd);
    for(let t=0;t<40;t++)play();
    assert.equal(m.players[0].hp,m.players[1].hp);
    assert.equal(m.players[0].hits,m.players[1].hits);
    if(cmd.act==="grapple")assert.equal(m.events.filter(e=>e.type==="grip-contest").length,1);
    else assert.equal(m.players[0].hits,1);
    for(const f of m.players){
      assert.equal(f.hp===100,cmd.act==="grapple");
      assert.equal(f.mode,"ready");
      assert.ok(Number.isFinite(f.x+f.z));
    }
    const far=pair(0,4);
    far.play(cmd,cmd);
    for(let t=0;t<40;t++)far.play();
    assert.ok(!far.m.events.some(e=>e.type==="grip-contest"));
  }
});

test("an old parry cannot give a seat priority in a later mutual grab",()=>{
  for(const seat of [0,1]){
    const {m,f,play}=pair(seat);
    Object.assign(m.players[1],{...structuredClone(m.players[0]),slot:1,x:m.players[1].x,angle:m.players[1].angle});
    f.guardContact={parry:true,attacker:1-seat,t:-45,until:-15,side:1};
    play({act:"grapple"},{act:"grapple"});
    assert.equal(m.events.at(-1).type,"grip-contest");
    assert.ok(m.players.every(p=>p.mode==="stun" && p.hp===100));
  }
});

test("compact frames switch on the start tick even if the strike repeats",()=>{
  for(const action of ["jab","rail_cross"]) {
    const {m,f}=pair();
    m.tick=20;
    Object.assign(f,{mode:"attack",action:"jab",actionInstance:1,actionStartedAt:1,actionTransitions:[],age:19,duration:35,hit:true});
    const prior=structuredClone(m);
    m.tick=24;
    Object.assign(f,{action,actionInstance:2,actionStartedAt:23,age:1,hit:false,stepIn:{angle:1,travel:.2}});
    const next=readFrame(prior,JSON.parse(JSON.stringify(packFrame(m))));
    const before=sampleFrame(prior,next,22.9).players[0];
    assert.equal(before.action,"jab");assert.equal(before.age,21.9);
    assert.ok(!before.stepIn);
    const after=sampleFrame(prior,next,23.5).players[0];
    assert.equal(after.action,action);assert.equal(after.actionStartedAt,23);
    assert.equal(after.age,.5);assert.equal(after.hit,false);
  }
});

test("all advertised routes finish with the requested button from confirmed hits",()=>{
  for(const [code,{move}] of Object.entries(recipes)) {
    assert.ok(matchesButton(move,code.endsWith("P")?"punch":"kick"),code);
    const {m,f,p,play}=pair();
    for(const c of code){
      Object.assign(p,{x:.45,hp:100,poise:100});
      Object.assign(f,{x:-.45,stamina:100});
      play({act:c==="P"?"punch":"kick"});
      for(let i=0;i<90 && f.mode!=="ready";i++)play();
    }
    assert.ok(m.events.some(e=>e.type==="combo" && e.label===recipes[code].name),code+" "+JSON.stringify(m.events));
  }
});
test("authority reports the actual ten-point grab threshold",()=>{
  const {f,play}=pair();
  f.stamina=7;
  play({act:"grapple"});
  assert.equal(f.inputFeedback.reason,"stamina");
});

test("obsolete alarms retire by immutable object ID even with a rewritten rules field",async()=>{
  let retired=false;
  const lab=new FightLab({id:{equals:id=>id==="broadcast-rules-29"},storage:{
    get:async()=>({kind:"show",rules:currentRules}),deleteAlarm:async()=>{retired=true;}
  }},{LAB:{idFromName:s=>s}});
  await lab.alarm();
  assert.ok(retired);
});

test("actual bytes bound chunked room and ladder requests",async()=>{
  for(const [path,n] of [["rooms",4096],["ladder",1024],["wrestlers",2048]]) {
    const body=new ReadableStream({start(c){
      c.enqueue(new Uint8Array(n));c.enqueue(new Uint8Array(1));c.close();
    }});
    const req=new Request("https://game/api/"+path,{method:"POST",headers:{
      "content-type":"application/json",origin:"https://game"},body,duplex:"half"});
    assert.equal((await worker.fetch(req,{})).status,413);
  }
});

test("visible approach changes the read, queued inputs do not, and classic stays available",()=>{
  const {m,f,p,play}=pair(0,3.5);
  for(let i=0;i<12;i++)play({},{x:1,run:true});
  assert.ok(f.intentMemory.find(r=>r.slot===p.slot).retreat>.6);
  for(let i=0;i<16;i++)play({},{x:-1,run:true});
  const read=f.intentMemory.find(r=>r.slot===p.slot);
  assert.ok(read.rush>.7 && read.retreat<.25);
  const copy=structuredClone(m);
  p.pendingPresses=[{at:m.tick,command:{act:"kick"}}];
  for(let i=0;i<5;i++){play();step(copy,[{},{}]);}
  assert.deepEqual(f.intentMemory,copy.players[0].intentMemory);
  const classic=createMatch({...m.options,intentPolicy:"classic"});
  for(let i=0;i<20;i++)step(classic,[{},{x:-1,run:true}]);
  assert.equal(classic.players[0].intentMemory,undefined);
});

test("a directed standing move selects the opponent on that side, never a teammate",()=>{
  for(const mode of ["royale","tag"]) {
    const m=createMatch({mode,venue:"dome",ids:["chad","dale","nova","mondo"]});
    const [a,b,c,d]=m.players;
    for(const [p,x] of [[a,0],[b,-.95],[c,.87],[d,1.31]])Object.assign(p,{x,z:0});
    step(m,[{act:"punch",x:1},{},{},{}]);
    assert.equal(a.target,mode==="tag"?3:2);
  }
});

test("portable props remain interruptible during gathering and flight meets the first obstruction",()=>{
  for(const outcome of ["interrupted","stopped","blocked","clean"]) {
    const m=createMatch({venue:"backstage",rules:currentRules}),[a,b]=m.players;
    const bin=()=>m.objects.find(o=>o.kind==="bin");
    Object.assign(a,{x:bin().x,z:bin().z});
    Object.assign(b,{x:a.x+2.4,z:a.z});
    const play=(cmd={})=>step(m,[cmd,{guard:outcome==="blocked"}]);
    play({act:"prop"});
    for(let i=0;i<19;i++)play();
    play({act:"kick"});
    assert.equal(bin().uses,2);
    assert.equal(bin().owner,0);
    if(outcome==="interrupted")Object.assign(a,{mode:"stun",action:null,age:0,duration:15});
    if(outcome==="stopped")Object.assign(m.objects.find(o=>o.kind==="lampLeft"),{x:a.x+1.18,z:a.z});
    for(let i=0;i<7;i++)play();
    assert.equal(b.hp,100);
    assert.ok(!m.events.some(e=>e.type==="gear-throw"));
    for(let i=0;i<40;i++)play();
    assert.equal(bin().flight??null,null);
    assert.equal(bin().owner,null);
    assert.equal(bin().uses,outcome==="interrupted"?2:1);
    assert.equal(m.events.filter(e=>e.type==="gear-hit").length,outcome==="clean"?1:0);
    assert.equal(m.events.filter(e=>e.type==="gear-clang").length,outcome==="stopped"?1:0);
    assert.equal(b.hp<100,outcome==="clean");
  }
});
