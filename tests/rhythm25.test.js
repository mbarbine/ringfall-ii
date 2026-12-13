// tests/rhythm25.test.js
import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createMatch,step} from "../src/simulation.js";
import {roster,venues,fighters,moves} from "../src/league.js";
import {strikes} from "../src/spotbook.js";
import {observeDecisions} from "../src/exchange-read.js";
import {packFrame,readFrame} from "../src/broadcast.js";
import {stageMoment} from "../src/performance.js";
import {terracePose} from "../src/terrace.js";
import {clearBodies} from "../src/body-clearance.js";
import {rematchCue} from "../src/scoreboard.js";
import {readFile} from "node:fs/promises";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {Vector3} from "three";
import {buildActor} from "../src/actors.js";
import {poseCard} from "../src/ensemble.js";
import art from "../src/data/visuals.json" with {type:"json"};

const pair=(i=0,range=1.03)=>{
  const m=createMatch({rules:25,seed:101,venue:"dome"});
  m.players[0].x=-range/2;m.players[1].x=range/2;
  const play=(a={},b={})=>step(m,i?[b,a]:[a,b]);
  return {m,f:m.players[i],p:m.players[1-i],play};
};
const punch={act:"punch"},kick={act:"kick"},grab={act:"grapple"};

test("five taps produce five starts on misses and a standing guard in either seat with a seekable trace",()=>{
  for(const seat of [0,1])for(const block of [true,false])for(const key of [punch,kick]) {
    const {m,f,p,play}=pair(seat,block?.96:3.4);
    p.guardHeld=block;
    const trace=observeDecisions(m),starts=[];
    let snapshot;
    for(let t=0;t<225;t++) {
      play(t<5?key:{},{guard:block});
      if(t===4) {
        assert.equal(f.pendingPresses.length,4);
        snapshot=structuredClone(m);
        const packet=packFrame(m);
        assert.equal(readFrame(m,packet).players[seat].inputFeedback.beats,key===punch?"PPPP":"KKKK");
        assert.ok(!JSON.stringify(packet).includes("pendingPresses"));
      }
      if(f.age===0 && f.mode==="attack")starts.push(f.action);
    }
    for(let t=5;t<225;t++)step(snapshot,seat?[{guard:block},{}]:[{},{guard:block}]);
    assert.deepEqual(snapshot,m);
    assert.equal(starts.length,5,starts.join(","));
    assert.ok(new Set(starts).size>=3,starts.join(","));
    assert.equal(f.hits,0);
    assert.equal(trace.filter(r=>r.status==="started" && r.outcome).length,5);
    assert.equal(p.blocks,block?5:0);
  }
});

test("a fresh guard, a changed target and an interruption cancel the entire remaining string",()=>{
  for(const cause of ["guard","stun","outside"]) {
    const {f,p,play}=pair(0,3.7);
    for(let t=0;t<5;t++)play(t%2?kick:punch);
    assert.equal(f.inputFeedback.beats,"KPKP");
    if(cause==="stun")Object.assign(f,{mode:"stun",age:0,duration:18});
    if(cause==="outside")p.outside=true;
    play({guard:cause==="guard"});
    assert.equal(f.pendingPresses.length,0);
    for(let i=0;i<175;i++)play();
    assert.equal(f.chain+f.kicks,1);
  }
});

test("a stored release fires only once at tick 22, a last-tick escape or paid reversal wins",()=>{
  for(const seat of [0,1])for(const outcome of ["throw","escape","switch","cancel"]) {
    const {m,f,p,play}=pair(seat);
    play(grab);
    for(let t=1;t<=22;t++) {
      const tap=outcome==="escape" && [5,13,22].includes(t);
      const reverse=outcome==="switch" && t===17;
      play(t===1?punch:t===7 && outcome==="cancel"?{act:"dodge"}:{},
        tap?kick:reverse?{...grab,guard:true}:{});
      if(t===1)assert.equal(readFrame(m,packFrame(m)).players[seat].commit,true);
      if(t<17 && outcome!=="cancel")assert.equal(f.mode,"grip");
    }
    assert.equal(f.commit,undefined);
    if(outcome==="throw")assert.deepEqual([f.mode,p.mode],["throw","thrown"]);
    if(outcome==="escape")assert.deepEqual([f.mode,p.mode,p.hits],["stun","ready",0]);
    if(outcome==="switch")assert.ok(p.rear && p.mode==="grip");
    if(outcome==="cancel")assert.ok(f.rear && f.mode==="grip");
    assert.equal(m.events.filter(e=>e.type==="lift").length,outcome==="throw"?1:0);
  }
});

test("all ordered fresh pairs can reach three real taps against early throws in both seats",()=>{
  let checks=0;
  for(const a of roster)for(const b of roster)if(a!==b)
    for(const owner of [0,1])for(const offset of [1,4,7,10]) {
      const m=createMatch({ids:[a.id,b.id],venue:"dome",seed:101,rules:25});
      m.players[0].x=-.53;m.players[1].x=.53;
      for(let t=0;t<=10;t++) {
        const cmd=[!t?grab:t===offset?punch:{},t%3===1 && t<10?kick:{}];
        step(m,owner?cmd.reverse():cmd);
      }
      assert.equal(m.players[1-owner].mode,"ready");
      assert.equal(m.events.at(-1).label,"Fought out of the grip");
      checks++;
    }
  assert.equal(checks,4048);
});

test("all builds stay clear of the apron on four sides in both rings",()=>{
  for(const venue of ["dome","turkey_dome"])for(const {id} of roster) {
    const m=createMatch({rules:25,venue,ids:[id,id==="dale"?"chad":"dale"]});
    const [f]=m.players,v=venues[venue],h=fighters[id].physics.standingHeightM;
    for(const side of [-1,1])for(const axis of ["x","z"])for(let i=0;i<16;i++) {
      Object.assign(f,{mode:"down",outside:true,age:28,landed:true,duration:140,x:0,z:0,
        [axis]:side*(v[axis]+.25),angle:i*Math.PI/8});
      clearBodies(m);
      for(const [along,r] of [[0,.2],[.62,.31],[.77,.35],[.98,.17]]) {
        const x=Math.abs(f.x-h*along*Math.sin(f.angle)),z=Math.abs(f.z-h*along*Math.cos(f.angle));
        assert.ok(x>=v.x+r || z>=v.z+r,id+" apron "+axis+" "+i);
        assert.ok(x<=v.x+2.6 && z<=v.z+2.6);
      }
    }
  }
});

test("all 24 return profiles animate with intact joints, and actual downed heads clear the apron",async()=>{
  const actors=await Promise.all(["chad","dale"].map(async id=>{
    const bytes=await readFile(new URL("../public"+art.fighters[id].model,import.meta.url));
    const rig=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),"");
    return buildActor(id,rig.scene);
  }));
  const samples=Object.keys(strikes).filter(id=>strikes[id].since===25);
  assert.equal(samples.length,24);
  try {
    const m=createMatch({rules:25,venue:"dome",ids:["chad","dale"]});
    const [f,p]=m.players;
    Object.assign(f,{x:-.5,z:0,angle:Math.PI/2});
    Object.assign(p,{x:.5,z:0,angle:-Math.PI/2});
    for(const id of samples) {
      const move=moves[id],wind=strikes[id].wind,kicking=move.animationKey==="kick";
      Object.assign(f,{mode:"attack",target:1,action:id,strikeKey:kicking?"K":"P",
        duration:wind+strikes[id].recovery+10,hit:false});
      const limb=actors[0].contacts[0][kicking?"leg":"arm"];
      const points=[];
      for(let age=0;age<=wind+10;age++) {
        f.age=age;m.tick++;poseCard(actors,m);
        const tip=limb.tip.getWorldPosition(new Vector3());
        assert.ok(Number.isFinite(tip.length()),id);
        points.push(tip);
      }
      assert.ok(points[wind].distanceTo(points[0])>.105,id);
    }
    for(const [i,actor] of actors.entries()) {
      const f=m.players[i];
      Object.assign(f,{mode:"down",outside:true,action:null,age:50,duration:150,
        landed:true,target:null,angle:Math.PI/2,x:6,z:2.75});
      clearBodies(m);
      for(let t=0;t<36;t++) {m.tick++;poseCard(actors,m);}
      for(const bone of ["head","chest","pelvis"])assert.ok(
        actor.bones[bone].getWorldPosition(new Vector3()).x>venues.dome.x+.1,bone);
    }
  } finally {for(const actor of actors)actor.release();}
});

test("presentation settles the knockout without changing the final snapshot, and holds feet in reduced motion",()=>{
  const {m,f,p}=pair(0,.3);
  m.result={method:"Knockout",winner:0,tick:0};m.phase="result";
  Object.assign(p,{mode:"stun",hp:0,angle:-Math.PI/2,falls:4});
  const before=structuredClone(m);
  const [a,b]=stageMoment(m,2.2,true).players;
  assert.equal(a.mode,"ready");assert.equal(b.mode,"down");assert.ok(b.age>25);
  assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>1);
  assert.match(rematchCue(m,1),/sweep/);
  assert.deepEqual(m,before);
  assert.deepEqual(terracePose(0,15,.75,.4,.8,0,0,true),terracePose(50,15,.75,.4,.8,0,0,true));
  assert.notDeepEqual(terracePose(1,15,.75,.4,.8,0,0,false),terracePose(1,15,.75,.4,0,0,0,false));
});

test("two complete rules 24 CPU tapes retain their pre-upgrade state",()=>{
  for(const [seed,hash] of [[110,"834316e2333f61b72ff93f66038f929041d51bdf4762ed827dac7f37f8eaea1f"],
    [386,"00513ceb1a6c77f57c69683cf9edeb64732ac60e85f88d17dab028c3b12cd33d"]]) {
    const m=createMatch({seed,rules:24,venue:seed===110?"dome":"backstage"});
    while(!m.result && m.tick<18000)step(m);
    assert.equal(createHash("sha256").update(JSON.stringify(m)).digest("hex"),hash);
  }
});
