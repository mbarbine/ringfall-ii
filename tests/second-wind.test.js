// tests/second-wind.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {historicalSnapshotExpected} from "./helpers/historical-snapshot-expectation.js";
import {createMatch,step} from "../src/simulation.js";
import {variation} from "../src/variations.js";
import {roster} from "../src/league.js";
import {observeDecisions} from "../src/exchange-read.js";
import {resistance,struggle} from "../src/struggle.js";
import {articulatedLift,supportTip} from "../src/secondary-motion.js";
import {surfaceStep} from "../src/surface-response.js";
import {BoutStory} from "../src/bout-story.js";
import {approach} from "../src/initiative.js";
import {gripTicks} from "../src/chain.js";
import {captureGuard,redirect,redirectStep} from "../src/defensive-step.js";

test("prior rules 25 tapes retain the complete state from the December 13 build",()=>{
  for(const [seed,venue,hash] of [[3831,"dome","762821ad14a76b126c4ff14b8eb0224475727a21b972e18f18cacb79cd48c289"],
    [9002,"yard","1b4723a2ec322e452f2a1d3c5ab63a77f4c7bb5af1342411746bf9599d16b967"]]){
    const m=createMatch({seed,rules:25,venue});
    while(!m.result&&m.tick<18000)step(m);
    const expected=historicalSnapshotExpected(`second-wind-${seed}`,hash);
    assert.equal(createHash("sha256").update(JSON.stringify(m)).digest("hex"),expected);
  }
});
test("landing on either side retires the dive and restores a standing punch queue",()=>{
  for(const side of [-1,1]){
    const m=createMatch({seed:233,venue:"turkey_dome"});
    const [f,p]=m.players;
    Object.assign(f,{mode:"perched",age:25,duration:180,x:-5.38,z:side*3.95});
    Object.assign(p,{x:0,z:0});
    f.angle=Math.atan2(-f.x,-f.z);
    step(m,[{act:"punch"},{}]);
    assert.equal(variation(f).id,"post/punch");
    const launch=f.airFrom;
    for(let i=0;i<160 && f.mode!=="ready";i++)step(m,[{},{}]);
    assert.equal(f.mode,"ready");
    assert.equal(f.airFrom,null);
    while(p.mode!=="ready" && m.tick<400)step(m,[{},{}]);
    Object.assign(f,{x:-.53,z:0,stamina:100,angle:Math.PI/2});
    Object.assign(p,{x:.53,z:0});
    step(m,[{act:"punch"},{}]);
    assert.equal(f.mode,"attack");
    assert.notEqual(variation({...f,airFrom:launch})?.family,"post");
    assert.equal(variation({...f,action:"running_uppercut",airFrom:launch}).family,"run");
    step(m,[{act:"kick"},{}]);
    assert.equal(f.pendingPresses.length,1);
  }
});

test("fresh hands retain their full 22 or 13 ticks through the release boundary across preserved and current rules",()=>{
  let cases=0;
  for(const a of roster)for(const b of roster)if(a!==b)
    for(const owner of [0,1])for(const paced of [false,true])for(const rules of [26,31,38,39])for(const final of [22,rules<38?32:23]){
      const m=createMatch({rules,ids:[a.id,b.id],venue:"dome",seed:101});
      m.players[0].x=-.53;m.players[1].x=.53;
      assert.equal(gripTicks(m)-10,rules<38?22:13);
      for(let t=0;t<=final;t++){
        const tap=paced?[final-6,final].includes(t):[final-6,final-3,final].includes(t);
        const pair=[!t?{act:"grapple"}:t===1?{act:rules<38?"punch":rules===38?"grapple":"throw"}:{},tap?{act:"kick",paced}:{}];
        step(m,owner?pair.reverse():pair);
        if(t===10)assert.equal(m.players[1-owner].breakout.points,0);
      }
      assert.equal(m.events.at(-1).label,"Fought out of the grip");
      assert.equal(m.players[1-owner].mode,"ready");
      cases++;
    }
  assert.equal(cases,16192);
});
test("paced effort never accumulates on hold and terminal fatigue stays closed",()=>{
  const m=createMatch(),p=m.players[0];m.tick=3900;
  p.breakout=resistance(m,p,"pin");
  const need=p.breakout.need;
  p.hp=1;
  for(let i=0;i<20;i++){
    m.tick++;struggle(m,p,"pin",i?{paced:true}:{act:"kick",paced:true});
  }
  assert.equal(p.breakout.points,1);assert.equal(p.breakout.need,need);
  p.breakout=null;p.stamina=0;p.poise=0;
  assert.equal(struggle(m,p,"lock",{act:"kick",paced:true},true),false);
  assert.ok(p.breakout.out);
  const drill=createMatch({mode:"training",drill:"clutch"});
  for(let t=0;t<65&&!drill.result;t++)step(drill,[t%6?{}:{act:"punch",paced:true},{}]);
  assert.equal(drill.result?.method,"Drill complete");
});
test("trace distinguishes five separate starts and their contact results",()=>{
  for(const rules of [26,27])for(const seat of [0,1]){
    const m=createMatch({rules,seed:101}),log=observeDecisions(m);
    m.players[0].x=-1.72;m.players[1].x=1.72;
    for(let i=0;i<250;i++){
      const commands=[i<5?{act:"punch"}:{},{}];
      step(m,seat?commands.reverse():commands);
    }
    assert.deepEqual(log.map(x=>x.seq),[1,2,3,4,5]);
    assert.equal(log.filter(x=>x.status==="started" && x.outcome).length,5);
    assert.ok(log.some(x=>x.options.length));
  }
});
test("a third seat can save a pair without inheriting either input",()=>{
  for(const mode of ["tag","royale"]){
    const m=createMatch({mode,venue:"dome",ids:["dale","chad","vex","atlas"]});
    const [f,p,other,help]=m.players;
    Object.assign(f,{x:.28,z:-1.25,angle:0,stamina:100});
    Object.assign(p,{x:-.9,z:0,angle:-Math.PI/2,mode:"down",duration:300,age:26,landed:true});
    Object.assign(other,{x:4,z:3});Object.assign(help,{x:-4,z:3});
    step(m,[{act:"punch"},{},{},{}]);
    assert.equal(f.mode,"mat");
    Object.assign(help,{x:f.x+.8,z:f.z});
    step(m,[{},{},{},{act:"grapple"}]);
    assert.equal(m.events.at(-1).type,"save");
    assert.equal(f.mode,"stun");assert.equal(p.mode,"down");
    assert.ok(!p.matPlay && !f.matPlay && !help.target);
  }
});
test("a redirect turns off line, a checked low kick retains its position",()=>{
  const m=createMatch({venue:"dome"}),[f,p]=m.players;
  Object.assign(f,{x:0,z:0,angle:0,guardStart:1,guardContact:{t:1}});
  Object.assign(p,{x:0,z:1,action:"jab"});
  m.tick=1;
  captureGuard(m,f,{x:1,z:0},p);redirect(m,f,p);
  for(let i=0;i<8;i++){m.tick++;redirectStep(m,f);}
  assert.ok(f.x>.22 && f.x<=.24);
  f.guardStart=m.tick;f.guardContact={t:m.tick};p.action="calf_kick";
  captureGuard(m,f,{x:0,z:-1},p);redirect(m,f,p);
  assert.ok(f.guardContact.check && !f.guardContact.redirect);
});
test("landing constraints survive seeking and discard broken support",()=>{
  const m=createMatch({venue:"backstage"}),p=m.players[0];
  const chain={first:.41,second:.32},sample=t=>articulatedLift(t,chain,true,2,.36);
  const initial=sample(.135);
  for(let i=1;i<95;i++)assert.ok(sample(i/120)>=0 && sample(i/120)<.73);
  assert.ok(initial>0);assert.equal(initial,sample(.135));
  m.objects=[];m.table={x:0,z:0,broken:false};
  for(const broken of [false,true]){
    m.table.broken=broken;
    const point={x:0,y:-1,z:0};
    supportTip(m,p,point,0,.09);assert.equal(point.y,.09);
    assert.equal(point.z===0,broken);
  }
  for(const venue of ["yard","dome","underground"]){
    const m=createMatch({venue}),p=m.players[0];
    Object.assign(p,{x:venue==="dome"?5.29:8.55,z:0,mode:"stun",
      reaction:{impulse:1,t:0,angle:Math.PI/2}});
    const events=[],start=p.x;
    for(;m.tick<15;m.tick++)surfaceStep(m,p,()=>{const e={};events.push(e);return e;});
    assert.equal(events.length,1);assert.ok(p.x<start);
  }
});
test("a rematch remembers the losing opening and a retry retains the selected approach",()=>{
  const m=createMatch({reply:"circle",seed:11}),story=new BoutStory();
  assert.equal(approach(m,m.players[1],m.players[0]).lane,.42);
  for(let i=0;i<3;i++){
    m.tick+=40;
    m.events.push({slot:0,n:++m.serial,t:m.tick,type:"kick",outcome:"hit",label:"Boot"});
    story.observe(m);story.observe(m);
  }
  assert.equal(story.best,3);assert.equal(story.adjustment(),"press");
  assert.equal(createMatch(m.options).options.reply,"circle");
});

test("a guarded drag can stand into a contested rear grip, but a timely peel still breaks it",()=>{
  for(const escape of [true,false]) {
    const m=createMatch({venue:"dome"}),[f,p]=m.players;
    Object.assign(f,{x:.28,z:-1.25,angle:0,stamina:100});
    Object.assign(p,{x:-.9,z:0,angle:-Math.PI/2,mode:"down",duration:300,age:26,landed:true});
    step(m,[{act:"grapple",guard:true},{}]);
    assert.ok(f.matPlay?.rise);
    for(let i=0;i<74 && f.mode==="mat";i++)step(m,[{},escape && i===29?{act:"grapple"}:{}]);
    if(escape){assert.equal(f.mode,"stun");assert.equal(p.mode,"down");}
    else{
      assert.ok(f.rear && p.rear && f.mode==="grip" && p.mode==="held");
      for(let i=0;i<20;i++)step(m,[{},{}]);
      step(m,[{act:"action",guard:true},{}]);
      assert.equal(m.lock?.owner,0);
    }
  }
});
