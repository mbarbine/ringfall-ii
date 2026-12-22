import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step} from "../src/simulation.js";
import {cpuCommand} from "../src/cpu-brain.js";
import {kineticPolicy} from "../src/kinetic-recovery.js";
import {gripPolicy} from "../src/grip-policy.js";
import {adapt,frameBudget} from "../src/frame-budget.js";

const card=(opts={})=>createMatch({kineticPolicy,gripPolicy,ids:["chad","dale"],...opts});
const tick=(m,cmd={})=>step(m,[cmd,{}]);
function retreat(policy=kineticPolicy){
  const m=card({kineticPolicy:policy});
  tick(m,{act:"dodge",pressId:1});
  for(let i=0;i<11;i++)tick(m);
  return m;
}

test("a single late retreat reply keeps its identity and starts on the legal exit tick",()=>{
  for(const act of ["punch","kick"]){
    const m=retreat(),[a]=m.players,press={act,pressId:2};
    tick(m,press);
    assert.equal(a.inputFeedback.status,"queued");
    tick(m,{act,pressId:3});
    assert.equal(a.inputFeedback.reason,"queue-full");
    while(a.age<16)tick(m);
    assert.equal(a.mode,"dodge");
    assert.equal(a.pendingPresses.length,1);
    tick(m,press);
    assert.equal(a.mode,"attack");
    assert.equal(a.age,0);
    assert.equal(a.actionPressId,2);
    assert.equal(a.strikeKey,act==="punch"?"P":"K");
    assert.deepEqual(a.inputReceipts.filter(r=>r.pressId===2).map(r=>[r.status,r.pressedAt,r.tick]),
      [["queued",13,13],["started",13,18]]);
    assert.equal(a.pendingPresses.length,0);
  }
});

test("guard, sprint, lost targets and ownership cancel the retreat reply",()=>{
  for(const cancel of [{guard:true},{x:-1,run:true},{neutral:true},null]){
    const m=retreat(),[a,b]=m.players;
    tick(m,{act:"kick",pressId:2});
    if(!cancel)Object.assign(b,{mode:"down",age:2,duration:100});
    tick(m,cancel??{});
    assert.equal(a.inputFeedback.status,"canceled");
    for(let i=0;i<8;i++)tick(m);
    assert.equal(a.mode,"ready");
    assert.equal(a.pendingPresses.length,0);
  }
});

test("early, modified and old-policy retreat presses cannot book a strike",()=>{
  for(const extra of [{guard:true},{run:true},{act:"grapple"},{early:true},{policy:"recovery-v1"}]){
    const m=retreat(extra.policy),[a]=m.players;
    if(extra.early)a.age=10;
    tick(m,{act:extra.act??"punch",run:extra.run,guard:extra.guard});
    assert.equal(a.pendingPresses.length,0);
    assert.equal(a.inputFeedback.status,"rejected");
  }
  assert.equal(card({kineticPolicy:"response-v3"}).options.kineticPolicy,undefined);
});

test("an exhausted guard rebuilds reserve without flicker or repeated parries",()=>{
  const m=card(),[a]=m.players;
  a.stamina=.7;
  const edges=[];
  for(let i=0;i<150;i++){
    const was=!!a.guard,energy=a.stamina;
    tick(m,{guard:true});
    if(a.guard!==was)edges.push([a.guard,energy]);
    assert.ok(a.guardStart==null);
  }
  assert.deepEqual(edges.map(e=>e[0]),[true,false,true]);
  assert.ok(edges[0][1]>=4 && edges[1][1]<=1 && edges[2][1]>=4);
  for(const [input,rate] of [[{},21],[{x:1},16],[null,13],[{act:"jump"},0]]){
    const c=card(),[f]=c.players;
    f.stamina=0;
    if(!input)Object.assign(f,{mode:"down",landed:true,age:10,duration:150});
    tick(c,input??{});
    assert.ok(Math.abs(60*f.stamina-rate)<1e-8);
  }
});

test("front releases share flight and impact clocks and clear both sides of the ring before landing",()=>{
  for(const slot of [0,1])for(const sign of [-1,1]){
    const ids=["chelsea","wrecking_ball"];
    if(slot)ids.reverse();
    const m=card({ids}),a=m.players[slot],b=m.players[1-slot];
    a.x=3.6*sign;b.x=4.6*sign;a.z=b.z=0;
    let flight=0,last;
    for(let i=0;i<100;i++){
      step(m,{[slot]:{act:i===0?"grapple":i===2?"slam":null},[1-slot]:{}});
      if(b.mode==="down")break;
      if(a.mode!=="throw")continue;
      assert.equal(b.mode,"thrown");
      assert.equal(b.age,a.age);
      assert.equal(b.age,flight++);
      last={x:b.x,z:b.z};
    }
    assert.ok(flight>30);
    assert.ok(b.landed && b.age===0);
    assert.equal(m.events.filter(e=>e.type==="throw").length,1);
    assert.ok(Math.hypot(b.x-last.x,b.z-last.z)<.02);
    tick(m);
    assert.equal(b.age,1);
  }
});

test("the CPU reads a visible swing once after its delay and relinquishes it at contact",()=>{
  const m=card({seed:6,difficulty:"hard"}),[a,b]=m.players;
  a.x=0;b.x=1.2;a.z=b.z=0;m.tick=120;
  step(m,[{},{act:"kick"}]);
  const rng=m.rng;
  for(let i=0;i<6;i++){
    assert.ok(!cpuCommand(m,a,{}).guard);
    tick(m);
  }
  assert.equal(cpuCommand(m,a,{}).guard,true);
  assert.equal(cpuCommand(m,a,{act:"kick"}).guard,true);
  assert.equal(m.rng,rng);
  b.target=1;
  assert.ok(!cpuCommand(m,a,{}).guard);
  b.target=0;
  a.pendingPresses=[{command:{act:"punch"}}];
  assert.ok(!cpuCommand(m,a,{}).guard);
  a.pendingPresses=[];
  b.hit=true;
  assert.ok(!cpuCommand(m,a,{}).guard);
});

test("Performance adapts only under sustained load and never restores shadows or supersampling",()=>{
  const b=frameBudget(false,true);
  for(const dt of [.12,.12,.12,2,.12,.12,.12])assert.equal(adapt(b,dt,false),false);
  assert.ok(adapt(b,.12,false));
  assert.equal(b.cap,.65);
  for(let i=0;i<1500;i++){
    adapt(b,.015,false);
    assert.ok(b.cap<=1 && !b.shadows);
  }
  assert.equal(b.cap,1);
});
