// tests/ringside-actions.test.js
import assert from "node:assert/strict";
import test from "node:test";
import {createMatch,step} from "../src/simulation.js";
import {venues} from "../src/league.js";
import {canSnare} from "../src/scramble.js";
import {stickVector} from "../src/thumbstick.js";
import {packFrame,readFrame} from "../src/broadcast.js";
import {guidance,touchAdvice} from "../src/controls.js";

function pair(options={}){
  const m=createMatch(options);
  m.players[0].x=-.51;
  m.players[1].x=.51;
  return m;
}
const advance=(m,n)=>{for(let i=0;i<n;i++) step(m,[{},{}]);};

test("touch dead zone, analog walk, diagonal limit and run hysteresis",()=>{
  assert.deepEqual(stickVector(.09,-.02),{x:0,z:0,run:false});
  assert.ok(Math.abs(stickVector(.465,0).x-.5)<1e-6);
  const diagonal=stickVector(3,-4);
  assert.equal(Math.hypot(diagonal.x,diagonal.z),1);
  assert.ok(diagonal.run && diagonal.z<0);
  assert.ok(stickVector(.75,0,true).run && !stickVector(.75,0).run);
  assert.ok(!stickVector(.64,0,true).run);
});

test("both seats can catch, escape or fall on all four sides without crossing the apron",()=>{
  for (const seat of [0,1]) for (const axis of ["x","z"]) for(const sign of [-1,1])
    for(const choice of ["guard","dodge","fall"]){
      const m=pair(), f=m.players[seat], p=m.players[1-seat];
      const gap=venues[m.options.venue][axis];
      Object.assign(f,{x:0,z:0,outside:true,[axis]:(gap+.38)*sign});
      Object.assign(p,{x:0,z:0,[axis]:(gap-.38)*sign});
      assert.equal(canSnare(m,f,p),true);
      step(m,[0,1].map(i=>i===seat?{act:"grapple"}:{}));
      assert.equal(f.mode,"snare");
      assert.equal(p.mode,"caught");
      advance(m,11);
      const escape=choice==="guard"?{guard:true}:choice==="dodge"?{act:"dodge"}:{};
      step(m,[0,1].map(i=>i===seat?{}:escape));
      advance(m,34);
      assert.equal(p.mode,choice==="fall"?"down":"ready");
      assert.ok(f.outside && !p.outside);
      assert.equal(m.events.at(-1).type,choice==="fall"?"ankle-fall":"ankle-escape");
    }
  const m=pair(),[f,p]=m.players;
  f.outside=true;
  assert.equal(canSnare(m,f,p),false);
  f.x=-6.2;p.x=-4.5;
  assert.equal(canSnare(m,f,p),false);
});

test("an early get-up tap survives impact, rolls once and raises guard on recovery",()=>{
  const m=pair(),f=m.players[0];
  Object.assign(f,{mode:"down",landed:false,age:0,duration:158});
  const tip=guidance(m,f,{KeyH:"action"});
  assert.match(tip.cue,/H \/ Y Get Up/);
  assert.equal(touchAdvice(m,f,tip,{coach:"",waiting:true}).word,"Jump"); // waiting for the first input
  step(m,[{act:"action",z:1},{}]);
  advance(m,22);
  assert.equal(f.z,0);
  assert.equal(f.duration,158);
  assert.equal(touchAdvice(m,f,tip,{coach:""}).word,"Get up");
  for(let i=0;i<60;i++){
    const z=f.z;
    step(m,[{act:"action",z:1},{}]);
    assert.ok(f.z>=z && f.z-z<.04);
    assert.equal(f.mode,"down");
  }
  const remote=readFrame(pair(),JSON.parse(JSON.stringify(packFrame(m))));
  assert.deepEqual(remote.players[0].wake,f.wake);
  step(m,[{guard:true},{}]);
  assert.equal(f.mode,"ready");
  assert.ok(Math.abs(f.z-.64)<1e-6 && f.guard);
  const old=pair({rules:7});
  Object.assign(old.players[0],{mode:"down",age:0,duration:158});
  step(old,[{act:"action",z:1},{}]);
  advance(old,83);
  assert.equal(old.players[0].mode,"down");
  advance(old,74);
  assert.equal(old.players[0].mode,"ready");
});

test("a short command selects each running branch and consumes its momentum",()=>{
  for (const [act,id] of [["punch","rebound"],["kick","jumping_knee"],["grapple","spear"]]){
    const m=pair(),[a,b]=m.players;
    a.rebound=50;
    step(m,[{act},{}]);
    assert.equal(a.action,id);
    assert.equal(a.rebound,0);
    advance(m,20);
    assert.ok(b.hp<100 && a.hits===1);
    if(id==="spear") assert.equal(b.mode,"down");
  }
  const m=pair();
  step(m,[{act:"grapple",guard:true},{}]);
  assert.equal(m.players[0].action,"headbutt");
  advance(m,24);
  assert.equal(m.players[0].hits,1);
});

test("rules20 preserves latest-press replacement and Guard cancellation",()=>{
  for(const guard of [false,true]){
    const m=pair({rules:20}),a=m.players[0];
    step(m,[{act:"punch",x:1},{}]);
    advance(m,a.duration-23);
    step(m,[{act:"punch"},{}]);
    step(m,[{act:"kick"},{}]);
    assert.equal(a.buffer.act,"kick");
    step(m,[{guard},{}]);
    advance(m,22);
    assert.equal(a.mode,guard?"ready":"attack");
    assert.equal(a.kicks,guard?0:1);
    assert.equal(a.buffer,null);
  }
});

test("the top elbow follows the committed line, a late sidestep leaves a miss",()=>{
  for(const evade of [false,true]){
    const m=pair({rules:39,impactPolicy:"floor-cues-v1"}),[a,b]=m.players;
    Object.assign(a,{x:-5.35,z:-3.95});
    Object.assign(b,{x:-2.65,z:-1.45});
    step(m,[{act:"action"},{}]); advance(m,33);
    step(m,[{act:"punch"},{}]);
    assert.equal(a.action,"aerial_elbow");
    for(let i=0;i<30;i++)step(m,[{},evade?{x:-1,z:1,run:true}:{}]);
    const landing=m.events.find(e=>e.type===(evade?"dive-miss":"dive-hit"));
    assert.ok(landing);
    assert.equal(landing.surfaceImpact?.kind,evade?undefined:"aerial");
    if(!evade)assert.equal(landing.surfaceImpact.material,"canvas");
    assert.equal(b.hp===100,evade);
    advance(m,62);
    assert.equal(a.mode,"ready");
  }
});

test("fresh one-fall matches use a five-minute clock without stretching sprints or historic tapes",()=>{
  assert.equal(pair().limit,18000);
  assert.equal(pair({format:"sprint"}).limit,3600);
  assert.equal(pair({rules:7}).limit,10800);
  const m=pair({rules:23}); // the previous one-use reversal
  step(m,[{act:"grapple"},{}]);
  advance(m,8);
  step(m,[{},{act:"punch"}]);
  assert.equal(m.players[1].mode,"ready");
  assert.equal(m.players[1].struggled,true);
  advance(m,32);
  step(m,[{act:"grapple"},{}]);
  advance(m,8);
  step(m,[{},{act:"kick"}]);
  assert.equal(m.players[1].mode,"held");
  step(m,[{},{act:"grapple"}]);
  assert.equal(m.players[1].mode,"ready");
});

test("the last stride survives a five-tick thumb handoff, but a brake or reversal cancels it",()=>{
  for (const [act,id] of [["punch","rebound"],["kick","jumping_knee"],["grapple","spear"]]) {
    for (const [rules,gap,stop,eligible] of [
      [18,0,{},true],[18,1,{},false],[19,0,{},true],[19,1,{},false],[20,0,{},true],[20,5,{},true],[20,6,{},false],
      [20,2,{guard:true},false],[20,2,{x:-1,run:true},false],
    ]) {
      const m=createMatch({ids:["chad","dale"],venue:"dome",rules}),[a,b]=m.players;
      a.x=-2.45; b.x=.75;
      for(let i=0;i<24;i++)step(m,[{x:1,run:true},{}]);
      for(let i=1;i<gap;i++)step(m,[stop,{}]);
      const remote=readFrame(createMatch(m.options),JSON.parse(JSON.stringify(packFrame(m))));
      if (eligible) {
        const tip=guidance(remote,remote.players[0],{KeyJ:"punch"});
        assert.deepEqual([tip.punch,tip.kick,tip.grab],["Line","Knee","Spear"]);
      }
      step(m,[{act,...(gap?{}:{x:1,run:true})},{}]);
      assert.equal(a.action===id,eligible,[act,rules,gap,JSON.stringify(stop),a.action].join(" "));
      if (!eligible) continue;
      assert.ok(!a.coast && !a.runTicks);
      const impact=id==="rebound"?(rules<20?5:11):id==="spear"?(rules<20?12:16):15;
      advance(m,impact-1);
      assert.equal(b.hp,100);
      step(m,[{},{}]);
      assert.ok(a.confirmed && b.hp<100,id+" "+rules+" "+gap);
    }
  }
});

test("running practice needs three distinct unblocked contacts, in any order",()=>{
  const m=createMatch({mode:"training",drill:"runway",ids:["chad","dale"],venue:"dome",seed:749});
  const [a,b]=m.players;
  const go=(cmd={})=>step(m,[cmd]);
  for(const [act,progress] of [["kick",1],["kick",1],["punch",2],["grapple",3]]) {
    for(let i=0;i<230 && (a.mode!=="ready" || b.mode!=="ready" || b.x-a.x<3.14);i++)
      go(a.mode==="ready" && b.x-a.x<3.14 ? {x:-1} : {});
    for(let i=0;i<40 && (a.runTicks<20 || b.x-a.x>1.55);i++)go({x:1,run:true});
    go();go();go({act});
    for(let i=0;i<20;i++)go();
    assert.ok(a.confirmed);
    assert.equal(m.progress,progress);
  }
  assert.equal(m.phase,"result");
  assert.deepEqual(m.runway,["jumping_knee","rebound","spear"]);
  const fresh=createMatch(m.options);
  const [first,second]=fresh.players;
  first.x=-.55; second.x=.55;
  step(fresh,[{act:"kick",guard:true,x:-1},{}]);
  assert.equal(first.action,"jumping_knee");
  advance(fresh,20);
  assert.ok(first.confirmed);
  assert.equal(fresh.progress,0,"a stationary knee must not count as a run");
});

test("braking at the opponent keeps Grab available, running through calls a spear",()=>{
  for(const run of [false,true]){
    const m=createMatch({ids:["chad","dale"],venue:"dome"}),[a,b]=m.players;
    a.x=-2.45; b.x=.75;
    for(let t=0;t<40 && b.x-a.x>1.07;t++)step(m,[{x:1,run:true},{}]);
    if (!run) step(m,[{},{}]);
    assert.equal(guidance(m,a,{}).grab,run?"Spear":"Grab");
    step(m,[{act:"grapple",run,x:run?1:0},{}]);
    assert.equal(a.mode,run?"attack":"grip");
    if(run)assert.equal(a.action,"spear");
  }
});
