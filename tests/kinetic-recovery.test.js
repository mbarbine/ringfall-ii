import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step} from "../src/simulation.js";
import {TurningPoints,resumeAt} from "../src/turning-point.js";
import {kineticPolicy,staminaCap} from "../src/kinetic-recovery.js";
import {cpuCommand} from "../src/cpu-brain.js";
import {gripPolicy} from "../src/grip-policy.js";
import {balance} from "../src/league.js";
import {landingPose} from "../src/movement-dynamics.js";
import {sampleFrame} from "../src/broadcast.js";
import {directionalGait} from "../src/motion.js";
import {locomotionProfile} from "../src/locomotion-profiles.js";

const card=(opts={})=>createMatch({kineticPolicy,spacing:"footwork-v3",directRoutes:"ring-v2",gripPolicy,...opts});
function advance(m,n,input={}){
  for(let i=0;i<n;i++)step(m,[input,{}]);
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} vs ${b}`);

test("standing and walking refill both seats at fixed rates up to individual caps",()=>{
  for(const [input,gain] of [[{},18],[{x:1},13],[{x:1,z:1},13],[{x:64/127},18-5*64/127],
    [{guard:true},-balance.block.holdDrainPerSecond]]){
    const m=card(),[a,b]=m.players;
    a.stamina=b.stamina=20;
    for(let i=0;i<60;i++)step(m,[{...input,x:-input.x||0},input]);
    near(a.stamina,20+gain);near(b.stamina,20+gain);
    advance(m,300);
    for(const p of m.players)near(p.stamina,staminaCap(p));
  }
});

test("sprinting and actions do not earn idle stamina or fund their own start",()=>{
  // The rejected Jump still cannot pay for itself. The next free tick
  // earns the recorded policy's recovery rate before another attempt.
  for(const [policy,rested] of [["response-v2",5.2],[kineticPolicy,5.219375]]){
    const m=card({kineticPolicy:policy}),[a]=m.players;
    a.stamina=10;
    advance(m,20,{x:-1,run:true});
    near(a.stamina,9);
    a.stamina=4.9;
    advance(m,1,{act:"jump"});
    assert.equal(a.mode,"ready");
    near(a.stamina,4.9);
    advance(m,1);
    near(a.stamina,rested);
    advance(m,1,{act:"jump"});
    assert.equal(a.mode,"jump");
    near(a.stamina,rested-5);
  }
});

test("a fall must land first, crawling spends energy and a wake ends recovery",()=>{
  const m=card(),[a]=m.players;
  Object.assign(a,{mode:"down",age:0,duration:200,stamina:10,landed:false});
  advance(m,24);
  near(a.stamina,10);
  advance(m,60);
  near(a.stamina,20);
  advance(m,10,{x:-1});
  assert.ok(a.crawl && a.stamina<20);
  const paid=a.stamina;
  advance(m,1,{act:"action"});
  assert.ok(a.wake);
  advance(m,30);
  near(a.stamina,paid);
});

test("neither seat gains during a hold, in flight or on the actual Slam tick",()=>{
  for(const owner of [0,1]){
    const m=card(),a=m.players[owner],b=m.players[1-owner];
    a.x=0;b.x=1;a.z=b.z=0;
    a.stamina=50;b.stamina=10;
    const press=act=>step(m,{[owner]:{act},[1-owner]:{}});
    press("grapple");
    assert.equal(a.mode,"grip");
    const start=b.stamina;
    for(let i=1;i<120 && b.mode!=="down";i++){
      press(i===2?"slam":null);
      near(b.stamina,start);
    }
    assert.ok(b.landed);
    assert.equal(m.events.findLast(e=>e.type==="throw").t,m.tick);
    advance(m,60);
    near(b.stamina,start+10);
  }
});

test("a hard reversal plants before changing direction, a retreating punch keeps its ground",()=>{
  const m=card(),[f]=m.players;
  advance(m,6,{x:1});
  const speed=f.vx;
  advance(m,1,{x:-1});
  assert.ok(f.vx>0 && f.vx<speed);
  advance(m,1,{x:-1});
  assert.ok(f.vx<0);
  function punch(m){
    const [a,b]=m.players;
    a.x=0;b.x=1;a.z=b.z=0;
    advance(m,4,{x:-1});
    advance(m,1,{act:"punch",x:-1});
    advance(m,1);
    assert.ok(a.attackEntry.forward<0);
    return a;
  }
  const old=punch(card({kineticPolicy:undefined})),fresh=punch(card());
  assert.equal(old.action,fresh.action);
  assert.equal(old.duration,fresh.duration);
  assert.ok(old.stepIn.travel>.3 && fresh.stepIn.travel<.02);
});

test("a real block gives the defender a same-button riposte before recovery",()=>{
  const m=card(),[a,b]=m.players;
  a.x=0;b.x=1.25;a.z=b.z=0;
  for(let i=0;i<30&&!m.events.length;i++)step(m,[i?{}:{act:"kick"},{guard:true}]);
  const block=m.events.at(-1);
  assert.equal(block.type,"block");
  const free=m.tick+a.duration-a.age;
  step(m,[{},{act:"punch"}]);
  advance(m,25);
  const reply=m.events.find(e=>e.riposte);
  assert.equal(reply.type,"punch");
  assert.equal(reply.attacker,b.slot);
  assert.ok(reply.t<free && reply.t-block.t<=26);
});

test("a tired CPU leaves the corner, keeps its plan past 14 and respects committed actions",()=>{
  const m=card(),[a,b]=m.players;
  a.x=5.41;b.x=4.3;a.z=b.z=3.9;a.stamina=9;a.age=b.age=30;m.tick=120;
  const rng=m.rng;
  const out=cpuCommand(m,a,{act:"punch"});
  assert.ok(out.x<0 && out.z<0 && !out.act && !out.run);
  const plan=a.cpuBrain.breather;
  a.stamina=15;m.tick++;
  assert.deepEqual(cpuCommand(m,a,{act:"grapple"}),out);
  assert.equal(cpuCommand(m,a,{guard:true}).guard,true);
  a.stamina=plan.target;m.tick++;
  cpuCommand(m,a,{});
  assert.equal(a.cpuBrain.breather,undefined);
  a.stamina=5;
  assert.equal(cpuCommand(m,a,{act:"jump"}).act,"jump");
  a.mode="grip";b.mode="held";
  assert.equal(cpuCommand(m,a,{act:"slam"}).act,"slam");
  assert.equal(m.rng,rng);
});

test("fresh pressure follows an observed breakaway only after the reaction beat",()=>{
  const m=card(),[a,b]=m.players;
  a.x=0;b.x=1.65;a.z=b.z=0;b.vx=2;a.age=b.age=30;m.tick=120;
  const first=cpuCommand(m,a,{x:1});
  assert.ok(!first.x);
  assert.ok(a.cpuBrain.readAgain>m.tick);
  m.tick+=16;
  const follow=cpuCommand(m,a,{});
  assert.ok(follow.x>.5 && !follow.run && !follow.act);
});

test("jump load follows body mass, slide follows traction, neither changes the takeoff clock",()=>{
  function land(id,movementTuning){
    const m=card({ids:[id,"dale"],movementTuning}),[a]=m.players;
    if(movementTuning)advance(m,10,{x:-1});
    advance(m,1,{act:"jump",x:movementTuning?-1:0});
    advance(m,33);
    assert.equal(a.mode,"jump");assert.ok(!a.landingMotion);
    advance(m,1);
    const record=a.landingMotion,slide=a.vx;
    assert.equal(record.t,m.tick);
    assert.ok(landingPose(record,m.tick+3).drop>0);
    advance(m,12);
    assert.ok(!a.landingMotion);
    return {record,slide};
  }
  const light=land("chelsea"),heavy=land("wrecking_ball");
  assert.ok(light.record.load<heavy.record.load);
  assert.equal(heavy.slide,0);
  const slick=land("chad",{version:2,tractionScale:.7}),firm=land("chad",{version:2,tractionScale:1.3});
  near(slick.record.vx,firm.record.vx);
  assert.ok(slick.record.vx<slick.slide && slick.slide<firm.slide && firm.slide<0);
});

test("local gait blends direction, reserve and speed and settles by the short arc",()=>{
  const m=card(),[f]=m.players;
  f.angle=Math.PI/2;
  for(const [vx,vz,family] of [[2,0,"gait"],[-2,0,"backpedal"],[0,2,"lateral"]]){
    f.vx=vx;f.vz=vz;
    for(const tired of [true,false]){
      f.stamina=tired?0:staminaCap(f);
      const value=directionalGait("stalk",f,0),profile=locomotionProfile(family,"stalk",tired);
      for(const key of Object.keys(value))near(value[key],profile[key]);
      near(directionalGait("stalk",f,1).lift,locomotionProfile("sprint","stalk",tired).lift);
    }
  }
  f.gaitPhase=.2;f.vx=f.vz=f.speed=0;
  const before=structuredClone(m);
  advance(m,1);
  near(sampleFrame(before,m,.5).players[0].gaitPhase,(.2+f.gaitPhase)/2);
});

test("only marked local cards opt in and serialized CPU matches reproduce",()=>{
  for(const mode of ["training","online"])assert.ok(!card({mode}).options.kineticPolicy);
  for(const mode of ["singles","gauntlet","royale","tag"]){
    const m=card({mode});
    assert.equal(m.options.kineticPolicy,kineticPolicy);
    const replay=createMatch(JSON.parse(JSON.stringify(m.options)));
    for(let i=0;i<360;i++){step(m);step(replay);}
    assert.deepEqual(m,replay);
  }
  const old=card({kineticPolicy:undefined});
  assert.ok(!("kineticPolicy" in old.options));
  old.players[0].stamina=5;
  advance(old,60);
  near(old.players[0].stamina,17);
});

test("saved inputs reproduce a real handoff against a CPU with either recovery policy",()=>{
  for(const policy of [undefined,kineticPolicy]){
    const m=card({kineticPolicy:policy}),points=new TurningPoints(),changes=[];
    let cmd={};
    while(!points.samples.length && m.tick<1800){
      const t=m.tick%200;
      const input=t<22?{x:.6}:t===22?{act:"kick"}:t===57?{act:"punch"}:
        t>66 && t<83?{guard:true}:t===94?{act:"jump"}:t>126 && t<153?{x:-1}:{};
      if(JSON.stringify(cmd)!==JSON.stringify(input)){
        cmd=input;
        changes.push([m.tick,cmd]);
      }
      step(m,{0:cmd});
      points.observe(m);
    }
    assert.ok(points.samples.length);
    const saved=JSON.parse(JSON.stringify({options:m.options,changes,point:points.samples[0]}));
    const replay=createMatch(saved.options);
    resumeAt(replay,saved.point,saved.changes);
    assert.deepEqual(replay,m);
  }
});

test("a front Slam through the ringside table still breaks it once before impact",()=>{
  const m=card(),[a,b]=m.players;
  a.x=b.x=7.1;a.z=-3;b.z=-2;a.outside=b.outside=true;
  for(let i=0;i<91;i++)advance(m,1,{act:i===0?"grapple":i===2?"slam":null});
  const breaks=m.events.filter(e=>e.type==="break"),throws=m.events.filter(e=>e.type==="throw");
  assert.equal(breaks.length,1);
  assert.equal(throws.length,1);
  assert.ok(m.table.broken && breaks[0].t<throws[0].t);
  assert.equal(m.marks.length,1);
  assert.equal(m.marks[0].t,throws[0].t);
});
