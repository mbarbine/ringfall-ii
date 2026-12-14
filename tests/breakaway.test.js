// tests/breakaway.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step} from "../src/simulation.js";
import {packFrame,readFrame} from "../src/broadcast.js";
import {breakoutCue,resistance} from "../src/struggle.js";
import {moves,roster} from "../src/league.js";
import {profiles} from "../src/breakaway.js";
import {contactZone} from "../src/impact.js";

const cmd=act=>({act});
const idle=[{},{}];
const wait=(m,n)=>{for(let i=0;i<n;i++)step(m,idle);};
const seat=(i,a,b={})=>i?[b,a]:[a,b];
function pair(gap=1.06,options={}) {
  const m=createMatch({venue:"dome",...options});
  m.players[0].x=-gap/2;m.players[1].x=gap/2;
  return m;
}
function takeoff(m,i,act,delay=8,turn=false) {
  step(m,seat(i,cmd("jump")));
  wait(m,delay);
  step(m,seat(i,{act,z:turn?1:0}));
  const f=m.players[i];
  assert.ok(f.flight);
  assert.equal(f.strikeKey,act==="kick"?"K":"P");
  assert.equal(f.inputFeedback.status,"started");
  assert.deepEqual(readFrame(m,JSON.parse(JSON.stringify(packFrame(m)))).players[i].flight,f.flight);
  return profiles[f.action].wind;
}
test("every wrestler can jump then strike early, at the apex or on the way down in both seats",()=>{
  const names=new Set();
  for(const [n,f] of roster.entries())for(const i of [0,1])for(const act of ["punch","kick"])
    for(const delay of [0,15,30])for(const turn of [true,false]){
      const ids=seat(i,f.id,roster[(n+1)%roster.length].id);
      const m=pair(1.12,{ids});
      const wind=takeoff(m,i,act,delay,turn);
      const a=m.players[i],p=m.players[1-i];
      names.add(a.action);
      wait(m,wind-1);
      assert.equal(a.hits,0);
      step(m,idle);
      assert.equal(a.hits,1,a.action);
      assert.ok(p.hp<100 && p.reaction.flight);
      wait(m,44);
      assert.equal(a.hits,1);assert.equal(a.mode,"ready");assert.ok(!a.flight);
    }
  assert.equal(names.size,4);
});
test("air strikes can whiff, miss after a dodge, hit a block or be parried",()=>{
  for(const response of ["short","dodge","block","parry"]){
    const m=pair(response==="short"?3.2:1.11),[a,b]=m.players;
    const wind=takeoff(m,0,"punch");
    for(let i=0;i<wind+7;i++)step(m,[{},response==="block" || response==="parry" && i>=wind-3?
      {guard:true}:response==="dodge" && i===wind-4?cmd("dodge"):{}]);
    assert.equal(a.hits,0);
    assert.equal(b.blocks,["parry","block"].includes(response)?1:0);
    assert.equal(m.events.at(-1).type,b.blocks?response:"miss");
    if(response==="parry")assert.ok(b.hype>=8);
  }
  const old=pair(1,{rules:23});
  step(old,[cmd("jump"),{}]);step(old,[cmd("kick"),{}]);
  assert.equal(old.players[0].mode,"jump");
});
test("sprint attacks resolve once, with range, direction and airborne overrides",()=>{
  for(const i of [0,1])for(const [gap,key,follow,name] of [
    [2.1,"kick",null,"runway_kick"],[1.2,"kick",null,"jumping_knee"],
    [1.23,"kick","across","pendulum_sweep"],[2.15,"punch",null,"diving_forearm"],
    [2.4,"jump","punch","meteor_high_punch"],[2.4,"jump","kick","jetstream_kick"],
    [2.45,"jump",null,"canyon_press"]]){
    const m=pair(gap),f=m.players[i],x=i?-1:1;
    Object.assign(f,{runTicks:25,vx:4.6*x});
    step(m,seat(i,{x,z:follow==="across"?-1:0,run:true,act:key}));
    if(key==="jump"){
      wait(m,follow?6:16);
      if(follow)step(m,seat(i,cmd(follow)));
    }
    assert.equal(f.action,name);
    wait(m,55);assert.equal(f.hits,1,name);
  }
});
test("on the mat, recovery attacks respect initial landing, proximity and direction",()=>{
  for(const key of ["kick","punch"])for(const gap of [1.1,2.5]){
    const m=pair(gap),f=m.players[0];
    Object.assign(f,{mode:"down",duration:135,age:14,landed:true});
    step(m,[cmd(key),{}]);assert.equal(f.mode,"down");wait(m,13);
    step(m,[cmd(key),{}]);
    if(gap>2){assert.equal(f.mode,"down");continue;}
    assert.equal(f.action,key==="kick"?"backspin_sweep":"spring_uppercut");
    wait(m,42);assert.equal(f.hits,1);
  }
});
test("a tap burst can beat a same-tick throw in either seat and cannot leak a strike",()=>{
  for(const i of [0,1]){
    const m=pair(),f=m.players[i],p=m.players[1-i];
    step(m,seat(i,{},cmd("grapple")));
    for(let n=0;n<3;n++){
      step(m,seat(i,cmd(["punch","grapple","kick"][n]),n===2?cmd("punch"):{}));
      if(n!==2){assert.equal(f.mode,"held");assert.equal(f.breakout.points,n+1);wait(m,5);}
    }
    assert.equal(f.mode,"ready");assert.equal(p.mode,"stun");assert.equal(f.hits,0);
    assert.equal(m.events.at(-1).type,"reversal");
  }
});
function pin(hp,stamina,poise,falls=0) {
  const m=pair();
  m.tick=2400;
  const [a,d]=m.players;
  Object.assign(d,{mode:"down",age:25,duration:180,hp,stamina,poise,falls,landed:true});
  step(m,[cmd("jump"),{}]);
  assert.equal(a.mode,"cover");
  wait(m,m.pin.path.duration);
  return m;
}
test("pins reward real taps and count timing, lock exhausted shoulders and respect the third count",()=>{
  const fresh=pin(84,70,85),tired=pin(21,17,9,3),spent=pin(3,5,5,5);
  const d=fresh.players[1];
  assert.ok(resistance(fresh,d,"pin").need<resistance(tired,tired.players[1],"pin").need);
  wait(fresh,38);step(fresh,[{},cmd("jump")]);
  assert.equal(d.breakout.points,2);assert.ok(fresh.pin);
  step(fresh,[{},cmd("punch")]);assert.equal(d.breakout.points,2);
  for(let n=0;n<22 && fresh.pin;n++){wait(fresh,4);step(fresh,[{},cmd("kick")]);}
  assert.equal(fresh.pin,null);assert.equal(d.mode,"kickout");
  for(let i=0;i<180;i++)step(spent,[{},cmd("action")]);
  assert.equal(spent.result.method,"Pinfall");
  wait(tired,65);
  assert.equal(breakoutCue(tired,tired.players[1]).points,0);
  for(let n=0;n<105 && tired.pin;n++)step(tired,[{},n%6?{}:cmd("punch")]);
  assert.equal(tired.pin,null);
  assert.equal(tired.events.at(-1).type,"near-fall");
});
test("a lock accepts a mixed burst and denies single-press escapes",()=>{
  const m=pair(),[a,d]=m.players;
  Object.assign(a,{mode:"grip",age:25,rear:true,target:1,duration:90});
  Object.assign(d,{mode:"held",age:25,rear:true,target:0,duration:90});
  step(m,[{guard:true,act:"action"},{}]);assert.ok(m.lock);
  wait(m,19);step(m,[{},cmd("grapple")]);assert.ok(m.lock);
  for(let i=0;i<90 && m.lock;i++)step(m,[{},i%5?{}:cmd(i%2?"punch":"kick")]);
  assert.equal(m.lock,null);assert.equal(d.mode,"ready");assert.equal(a.mode,"stun");
});
test("rules 27 neutral taps retain their weighted fundamentals and seeded replays",()=>{
  const run=act=>{
    const stream=[];
    for(const [idx,who] of roster.entries()){
      const ids=[who.id,roster[(idx+1)%roster.length].id],m=pair(.96,{ids,seed:1226+idx,rules:27});
      const [a,b]=m.players;
      for(let i=0;i<8;i++){
        Object.assign(a,{mode:"ready",age:0,x:-.49,stamina:90});
        Object.assign(b,{mode:"ready",age:0,x:.49,hp:100,poise:100});
        step(m,[cmd(act),{guard:i%4===3}]);
        assert.equal(moves[a.action].animationKey==="kick",act==="kick");
        if(i)assert.notEqual(a.action,stream.at(-1));
        stream.push(a.action);wait(m,24);
      }
    }
    return stream;
  };
  for(const act of ["punch","kick"]){
    const a=run(act);assert.deepEqual(a,run(act));assert.ok(new Set(a).size>10);
    if(act==="punch")for(const id of ["left_hook","right_hook","jab","low_punch","high_punch"])assert.ok(a.includes(id),id);
  }
});
test("current neutral attempts use both contact sides and levels through full recovery",()=>{
  const run=(act,slot)=>{
    const stream=[];
    for(const [idx,who] of roster.entries()){
      const ids=seat(slot,who.id,roster[(idx+1)%roster.length].id);
      const m=pair(.98,{ids,seed:1226+idx}),a=m.players[slot],b=m.players[1-slot];
      Object.assign(a,{x:-.49,angle:Math.PI/2});
      Object.assign(b,{x:.49,angle:-Math.PI/2});
      for(let t=0;t<12;t++)step(m,seat(slot,{},{guard:true}));
      const attempts=[];
      for(let i=0;i<8;i++){
        // Restore the practice distance only after the preceding action has
        // recovered; no forced ready state manufactures another attempt.
        assert.equal(a.mode,"ready");assert.equal(b.mode,"ready");
        Object.assign(a,{x:-.49,z:0,stamina:90});
        Object.assign(b,{x:.49,z:0,hp:100,poise:100,stamina:100});
        step(m,seat(slot,{act,pressId:i+1},{guard:true}));
        assert.equal(a.inputFeedback.status,"started");
        assert.equal(a.actionPressId,i+1);
        assert.equal(moves[a.action].animationKey==="kick",act==="kick");
        const row={move:a.action,zone:contactZone(a.action),contacts:[]};
        if(i)assert.notEqual(row.move,attempts.at(-1).move);
        for(let t=0;t<100 && (a.mode!=="ready" || b.mode!=="ready");t++){
          step(m,seat(slot,{},{guard:true}));
          for(const event of m.events.filter(e=>e.t===m.tick && e.attacker===slot && e.outcome))
            row.contacts.push({outcome:event.outcome,side:b.guardContact?.side,t:event.t});
        }
        assert.equal(a.mode,"ready");assert.equal(b.mode,"ready");
        assert.equal(row.contacts.length,1,who.id+" "+row.move);
        assert.equal(row.contacts[0].outcome,"block");
        attempts.push(row);
      }
      assert.equal(b.blocks,8);
      assert.deepEqual([...new Set(attempts.map(row=>row.contacts[0].side))].sort(),[-1,1],who.id+" "+act);
      assert.ok(new Set(attempts.map(row=>row.zone)).size>=2,who.id+" "+act);
      stream.push(...attempts);
    }
    return stream;
  };
  for(const act of ["punch","kick"])for(const slot of [0,1]){
    const attempts=run(act,slot);
    assert.deepEqual(attempts,run(act,slot));
    assert.ok(new Set(attempts.map(row=>row.move)).size>10);
  }
});
test("current directional calls retain the requested fundamentals in either seat",()=>{
  const calls=[
    [{act:"punch",x:-1},"left_hook"],
    [{act:"punch",x:1},"right_hook"],
    [{act:"punch",z:-1,guard:true},"high_punch"],
    [{act:"punch",z:1,guard:true},"low_punch"],
    [{act:"kick",z:-1},"high_kick"],
    [{act:"kick",x:1},"side_kick"],
    [{act:"kick",z:1},"calf_kick"],
  ];
  for(const [idx,who] of roster.entries())for(const slot of [0,1])for(const [input,expected] of calls){
    const m=pair(.98,{ids:seat(slot,who.id,roster[(idx+1)%roster.length].id),seed:1226+idx});
    const a=m.players[slot],b=m.players[1-slot];
    Object.assign(a,{x:-.49,angle:Math.PI/2});
    Object.assign(b,{x:.49,angle:-Math.PI/2});
    step(m,seat(slot,{...input,pressId:1}));
    assert.equal(a.inputFeedback.status,"started");
    assert.equal(a.action,expected,who.id+" "+JSON.stringify(input));
  }
});
test("air time and beat the count can both be completed with primary controls",()=>{
  for(const drill of ["airborne","breakout"]){
    const m=createMatch({mode:"training",drill});
    for(let n=0;n<430&&!m.result;n++){
      const f=m.players[0];
      step(m,[drill==="breakout"?n%7===0?cmd("action"):{}:
        f.mode==="ready"?cmd("jump"):f.mode==="jump" && f.age===10?cmd(m.progress?"kick":"punch"):{}]);
    }
    assert.equal(m.result?.method,"Drill complete",drill);
  }
});
