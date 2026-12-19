// tests/mat-combat.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { createMatch, step } from "../src/simulation.js";
import { actions, blows, matChoice, matOption, matTargets } from "../src/mat-exchange.js";
import { packFrame, readFrame, sampleFrame } from "../src/broadcast.js";
import { venues } from "../src/league.js";
import { guidance } from "../src/controls.js";

const commands={senton:{act:"fly"},elbow_drop:{act:"punch"},leg_drop:{act:"kick"},
  head_plunge:{act:"kick",guard:true},mount:{act:"punch",guard:true},
  hair_drag:{act:"grapple"},pull_out:{act:"grapple"}};
const copy=value=>structuredClone(value);
const near=(a,b,message)=>assert.ok(Math.abs(a-b)<1e-8,message+` (${a} != ${b})`);
function setup(id="elbow_drop",slot=0,options={}) {
  const m=createMatch({ids:["chad","dale"],seed:705,venue:"dome",...options});
  const a=m.players[slot],b=m.players[1-slot],pull=id==="pull_out";
  Object.assign(a,{x:pull?-6.18:.28,z:pull?0:-1.25,angle:pull?Math.PI/2:0,
    outside:pull,stamina:100,mode:"ready",age:0});
  Object.assign(b,{x:pull?-5.43:-.9,z:0,angle:-Math.PI/2,outside:false,
    mode:"down",duration:300,age:26,landed:true,wake:null,matSafeUntil:0,stamina:100});
  const play=(attack={},defense={})=>step(m,{[slot]:attack,[1-slot]:defense});
  return {m,a,b,play};
}
const room=m=>readFrame(createMatch(m.options),JSON.parse(JSON.stringify(packFrame(m))));

test("seven ground moves commit both seats, charge stamina, land once, and restore control",()=>{
  for(const slot of [0,1])for(const id of Object.keys(commands)) {
    const {m,a,b,play}=setup(id,slot),start=copy(b),def=actions[id];
    assert.equal(matChoice(m,a,b,commands[id]),id);
    play(commands[id]);
    assert.equal(a.mode,"mat",id);
    assert.equal(b.mode,"grounded",id);
    near(a.stamina,100-def.cost,id+" cost");
    const hitTick=id==="hair_drag"?Infinity:id==="pull_out"?def.end-9:def.contact;
    let damaged=false;
    while(a.mode==="mat" && m.tick<160) {
      const next=a.age+1;
      play();
      if(next<hitTick)assert.equal(b.hp,100,id+" early damage");
      else if(next===hitTick) {assert.ok(b.hp<100,id+" contact");damaged=true;}
      if(a.mode==="mat")assert.equal(a.age,b.age,id+" paired age");
    }
    assert.equal(m.tick,def.end+1,id+" release tick");
    assert.equal(a.mode,"ready");assert.equal(b.mode,"down");
    assert.equal(a.matPlay,null);assert.equal(b.matPlay,null);
    assert.ok(b.matSafeUntil>m.tick);
    const hits=m.events.filter(e=>e.mat&&e.outcome==="hit");
    assert.equal(hits.length,id==="hair_drag"?0:1,id+" duplicate damage");
    assert.equal(damaged,id!=="hair_drag");
    if(id==="hair_drag")assert.ok(Math.hypot(start.x-b.x,start.z-b.z)>.5);
    if(id==="pull_out")assert.equal(b.outside,true);
    const packet=room(m);
    assert.equal(packet.players[slot].matPlay,null);
    assert.equal(packet.players[1-slot].hp,b.hp);
  }
});

test("drop guard, early roll and a missed landing use distinct contact outcomes",()=>{
  for(const slot of [0,1])for(const id of ["elbow_drop","leg_drop","head_plunge","mount"])
    for(const defense of ["guard","roll"]) {
      const {m,a,b,play}=setup(id,slot);
      play(commands[id]);
      while(a.mode==="mat" && a.age<actions[id].contact) {
        play({},defense==="guard"?{guard:true}:a.age===8?{act:"dodge",x:1}:{});
      }
      assert.equal(b.hp,100);
      const impact=m.events.findLast(e=>e.mat&&e.outcome);
      assert.equal(impact.outcome,defense==="guard"?"block":"evade");
      assert.equal(a.hits,0);
      if(defense==="guard")assert.ok(b.blocks>0);
      else {
        assert.ok(Math.hypot(b.x-a.matPlay.origin.x,b.z-a.matPlay.origin.z)>.8);
        assert.equal(a.duration,a.age+32);
      }
    }
});

test("mounted punches require separate beats and allow defense between them",()=>{
  for(const slot of [0,1]) {
    const {m,a,b,play}=setup("mount",slot);
    play(commands.mount);
    while(a.mode==="mat")play({act:"punch"});
    const landed=m.events.filter(e=>e.mat&&e.type==="punch");
    assert.deepEqual(landed.map(e=>e.t),blows.map(t=>t+1));
    assert.equal(landed[0].side,-landed[1].side);
    assert.equal(landed[0].side,landed[2].side);
    assert.equal(landed[0].zone,"head");
    assert.ok(b.wear.some(n=>n>=.6));
    assert.equal(a.hits,4);
    near(a.stamina,100-actions.mount.cost-12,"mounted cost");
    const escaped=setup("mount",slot);
    escaped.play(commands.mount);
    while(escaped.a.age<49)escaped.play();
    escaped.play({act:"punch"},{act:"grapple"});
    assert.equal(escaped.a.mode,"stun");assert.equal(escaped.b.mode,"down");
    assert.equal(escaped.m.events.at(-1).type,"escape");
    assert.equal(escaped.m.events.at(-1).mat,true);
  }
});

test("rules 30 · a mounted press queues one next beat across a late painted cue, never an automatic follow-up",()=>{
  for(const slot of [0,1])for(const [at,beat] of [[26,45],[46,66],[67,87]]) {
    const {m,a,b,play}=setup("mount",slot,{rules:30});
    play(commands.mount);
    while(a.age<25)play();
    assert.equal(guidance(m,a,{}).cue,"Punch to queue");
    while(a.age<at-1)play();
    play({act:"punch"});
    assert.equal(a.matPlay.queued,beat);
    assert.equal(a.matPlay.queuedAt,at);
    assert.equal(guidance(m,a,{}).cue,"Punch queued");
    const packet=room(m);
    assert.equal(packet.players[slot].matPlay.queued,beat);
    assert.equal(packet.players[slot].matPlay.queuedAt,at);
    // A second press before impact cannot reserve another automatic beat.
    play({act:"punch"});
    assert.equal(a.matPlay.queuedAt,at);
    while(a.age<87)play();
    const strikes=m.events.filter(e=>e.mat&&e.type==="punch");
    assert.deepEqual(strikes.map(e=>e.t),[beat+1]);
    assert.equal(guidance(m,a,{}).cue,"Finishing the mount");
    assert.equal(guidance(m,b,{}).cue,"Mount ending");
    const hp=b.hp;
    play({act:"punch"});
    assert.equal(a.matPlay.queued,null);
    while(a.mode==="mat")play();
    assert.equal(b.hp,hp);
    assert.equal(a.hits,2,"pounce and exactly one deliberate strike");
  }
});

test("hair grip can be broken, rolls respect ropes, and unsafe drags are refused",()=>{
  const drag=setup("hair_drag");drag.play(commands.hair_drag);
  while(drag.a.age<23)drag.play();
  drag.play({}, {act:"grapple"});
  assert.equal(drag.a.mode,"stun");assert.equal(drag.b.mode,"down");
  const bounded=setup("leg_drop"),v=venues.dome;
  bounded.b.z=v.z-.27;bounded.a.z=v.z-1.2;
  bounded.play(commands.leg_drop);
  assert.equal(bounded.a.mode,"mat");
  for(let t=0;t<12;t++)bounded.play({},t===6?{act:"dodge",x:1}:{});
  assert.equal(bounded.b.matPlay.evade,undefined,"roll must not cross the rope");
  assert.ok(bounded.b.z<v.z-.22);
  const blocked=setup("hair_drag");
  blocked.b.z=v.z-.27;blocked.a.z=v.z-1.15;
  blocked.play({act:"grapple",z:1});
  assert.notEqual(blocked.a.mode,"mat","drag must have space for the whole body");
});

test("apron extraction crosses each rope once, stays on the floor and remains escapable",()=>{
  for(const slot of [0,1])for(const axis of ["x","z"])for(const sign of [-1,1]) {
    const {m,a,b,play}=setup("pull_out",slot),edge=venues.dome[axis];
    m.table.broken=true;
    Object.assign(a,{x:0,z:0,[axis]:sign*(edge+.43)});
    Object.assign(b,{x:0,z:0,[axis]:sign*(edge-.32),angle:axis==="x"?sign*Math.PI/2:sign<0?Math.PI:0});
    a.angle=b.angle+Math.PI;
    play(commands.pull_out);assert.equal(a.mode,"mat",`${slot}/${axis}/${sign}`);
    let crossings=0,was=b.outside,last=b[axis];
    while(a.mode==="mat") {
      play();
      if(b.outside!==was)crossings++;
      was=b.outside;
      assert.ok(sign*(b[axis]-last)>-1e-8,"pull cannot reverse or snap");
      last=b[axis];
    }
    assert.equal(crossings,1);assert.ok(b.outside);
    assert.ok(Math.abs(b[axis])>edge+2);
  }
  const obstructed=setup("pull_out");
  Object.assign(obstructed.a,{x:6.18,angle:-Math.PI/2});
  Object.assign(obstructed.b,{x:5.43,angle:Math.PI/2});
  assert.equal(matOption(obstructed.m,obstructed.a,obstructed.b),undefined,
    "the announce table blocks the extraction path");
  const escape=setup("pull_out");escape.play(commands.pull_out);
  escape.play({}, {act:"dodge"});
  assert.equal(escape.b.outside,false);assert.equal(escape.b.hp,100);
});

test("room interpolation reveals ground impacts and escapes on their actual ticks",()=>{
  for(const id of ["elbow_drop","mount","pull_out"])
    for(const escape of [false,true]) {
      const {m,a,play}=setup(id),frames=[copy(m)];
      play(commands[id]);frames.push(copy(m));
      while(a.mode==="mat" && m.tick<150) {
        play(id==="mount"?{act:"punch"}:{},escape&&a.age===8?{act:"dodge",x:1}:{});
        frames.push(copy(m));
      }
      for(let j=0;j<frames.length-4;j+=4) {
        const before=room(frames[j]),after=room(frames[j+4]);
        for(let t=j+1;t<j+4;t++) {
          const displayed=sampleFrame(before,after,t),actual=frames[t];
          for(const slot of [0,1]) {
            const f=displayed.players[slot],p=actual.players[slot];
            assert.equal(f.hp,p.hp,`${id}/${escape}/${t} HP`);
            assert.equal(f.mode,p.mode,`${id}/${escape}/${t} mode`);
            if(f.matPlay) {
              assert.equal(f.age,p.age,`${id}/${escape}/${t} age`);
              assert.equal(f.matPlay.impact,p.matPlay.impact,`${id}/${escape}/${t} impact`);
              assert.equal(f.matPlay.evade,p.matPlay.evade,`${id}/${escape}/${t} escape`);
              near(f.x,p.x,`${id}/${escape}/${t} x`);near(f.z,p.z,`${id}/${escape}/${t} z`);
            }
          }
        }
      }
    }
});

test("rules 19 retain the old ground inputs and current seeded play remains reproducible",()=>{
  for(const id of ["elbow_drop","leg_drop","head_plunge","hair_drag"]) {
    const {m,a,b,play}=setup(id,0,{rules:19});
    assert.equal(matOption(m,a,b),undefined);
    play(commands[id]);assert.notEqual(a.mode,"mat");
    assert.equal(m.version,19);
  }
  const options={seed:19750,ids:["chelsea","atlas"],difficulty:"hard",rules:20};
  const first=createMatch(options),again=createMatch(options);
  for(let i=0;i<1800;i++) {step(first);step(again);}
  assert.deepEqual(first,again);
  const {m,a,b,play}=setup("mount");
  play(commands.mount);b.mode="ready";play();
  assert.equal(a.mode,"ready","lost pair must release the remaining owner");
  const head=matTargets(b).head;
  assert.ok(Number.isFinite(head.x)&&Number.isFinite(head.z));
});

test("rules 30 · a body hook spends one beat, spares head wear, and only appears when selected",()=>{
  for(const slot of [0,1]) {
    const {m,a,b,play}=setup("mount",slot,{rules:30});
    play(commands.mount);
    while(a.age<42)play();
    const before=room(m),hp=b.hp,wear=copy(b.wear),energy=a.stamina;
    assert.equal(guidance(m,a,{}).kick,"Body hook");
    play();
    play({act:"kick"});
    assert.equal(guidance(m,a,{}).cue,"Body hook queued");
    play({act:"punch"});
    play();
    const after=room(m);
    for(let age=43;age<=45;age++) {
      const shown=sampleFrame(before,after,before.tick+age-42).players[slot].matPlay;
      assert.equal(!!shown.queued,age===44);
      assert.equal(!!shown.body,age>=44);
      assert.equal(shown.impact,age===45?45:25);
    }
    assert.deepEqual(b.wear,wear);
    assert.ok(b.hp<hp);
    near(a.stamina,energy-5,"one charge");
    assert.deepEqual(m.events.filter(e=>e.move==="mat_body_hook").map(e=>e.zone),["body"]);
    while(a.mode==="mat" && m.tick<150)play();
    assert.equal(m.events.filter(e=>e.outcome==="hit").length,2);
  }
});

test("a blocked mount lets either defender bridge out and cancel the next queued beat",()=>{
  for(const slot of [0,1]) {
    const {m,a,b,play}=setup("mount",slot);
    play(commands.mount);
    while(a.age<44)play({act:"kick"});
    const hp=b.hp;
    play({},{guard:true});
    assert.equal(b.hp,hp);
    assert.equal(guidance(m,b,{}).cue,"Guard + Grab · Bridge out");
    const stamina=b.stamina,before=room(m);
    play({act:"punch"});
    play({},{act:"grapple",guard:true});
    assert.equal(a.matPlay.queued,null);
    near(b.stamina,stamina-9,"one escape");
    play();
    const after=room(m);
    assert.equal(sampleFrame(before,after,before.tick+1).players[slot].matPlay.bridge,undefined);
    assert.equal(sampleFrame(before,after,before.tick+2).players[slot].matPlay.bridge.t,47);
    for(let i=1;i<27;i++)play({act:"kick"},{act:"grapple",guard:true});
    assert.equal(a.mode,"stun");
    assert.equal(b.mode,"ready");
    assert.equal(b.hp,hp);
    assert.equal(m.events.filter(e=>e.move==="bridge_escape").length,1);
    assert.ok(b.matSafeUntil>m.tick);
  }
});

test("bridge needs guard, stamina and a fresh block, and old rooms still ignore Kick on mount",()=>{
  for(const reason of ["late","tired","unguarded","legacy"]) {
    const {m,a,b,play}=setup("mount",0,reason==="legacy"?{rules:27}:{});
    play(commands.mount);
    while(a.age<25)play({},{guard:true});
    if(reason==="late")while(a.age<40)play();
    if(reason==="tired")b.stamina=8;
    play({act:"kick"},{guard:reason!=="unguarded",act:"grapple"});
    assert.ok(!a.matPlay?.bridge,reason);
    if(reason==="legacy")assert.ok(!a.matPlay?.queued);
    assert.ok(!m.events.some(e=>e.move==="bridge_escape"));
  }
});

test("mounted bursts retain three separate taps, with a bonus only for clean changes of level",()=>{
  for(const slot of [0,1])for(const code of ["PKP","KPK","PP","P","KKKK","PPP",""]) {
    const {m,a,play}=setup("mount",slot);
    play(commands.mount);
    for(const key of code)play({act:key==="P"?"punch":"kick"});
    assert.equal(room(m).players[slot].rideInputs,undefined);
    while(a.mode==="mat")play();
    const hits=m.events.filter(e=>e.mat && e.type==="punch");
    assert.equal(hits.map(e=>e.zone==="head"?"P":"K").join(""),code.slice(0,3));
    assert.equal(hits.some(e=>e.mountFinish),["PKP","KPK"].includes(code));
    if(code==="PKP")assert.ok(hits.at(-1).mark);
    assert.equal(a.rideInputs,undefined);
  }
});
test("a blocked beat, bridge, early roll or attacker cancel clears the rest of the ride",()=>{
  for(const stop of ["guard","bridge","dodge","cancel"]) {
    const {m,a,play}=setup("mount");
    play(commands.mount);
    for(const act of ["punch","kick","punch"])play({act});
    for(let t=4;t<112;t++) {
      const defender=stop==="dodge" && t===10?{act:"dodge"}:stop==="bridge" && t===48?{guard:true,act:"grapple"}:
        ["guard","bridge"].includes(stop) && t===45?{guard:true}:{};
      play(stop==="cancel" && t===30?{act:"dodge"}:{},defender);
    }
    assert.equal(m.events.filter(e=>e.mat&&e.type==="punch").length,0,stop);
    assert.equal(a.rideInputs,undefined);
  }
});

test("a press during the fall waits for a legal landing and never becomes a stray standing attack",()=>{
  for(const id of Object.keys(commands))for(const stop of ["keep","cancel","wake","out"]) {
    const {m,a,b,play}=setup(id);
    b.age=12;
    play(commands[id]);
    assert.equal(a.groundPress?.id,id);
    assert.equal(a.mode,"ready");
    assert.equal(room(m).players[0].groundPress,undefined);
    if(stop==="wake")Object.assign(b,{mode:"ready",age:0});
    if(stop==="out")b.x=4;
    play(stop==="cancel"?{act:"dodge"}:{});
    while(m.tick<17)play();
    assert.equal(a.groundPress,undefined);
    if(stop==="keep") {
      assert.equal(a.action,id);
      assert.equal(a.inputFeedback.pressedAt,1);
      assert.equal(a.inputFeedback.status,"started");
    }else assert.ok(!["mat","attack"].includes(a.mode));
  }
});

test("Kick rolls before a drop, breaks a mount between beats and bridges a blocked beat",()=>{
  for(const slot of [0,1])for(const at of [8,28,45]) {
    const {m,a,b,play}=setup("mount",slot);
    play(commands.mount);
    while(a.age<at)play(a.age===37?{act:"kick"}:{},{guard:a.age===44});
    assert.equal(guidance(m,b,{}).kick,at===8?"Roll":at===28?"Kick off":"Bridge");
    play({},{act:"kick"});
    if(at===8)assert.ok(b.matPlay.evade);
    if(at===28)assert.equal(a.mode,"stun");
    if(at===45)assert.ok(b.matPlay.bridge);
  }
});

test("ground impact uses its real venue; blocks and older recordings get no receipt",()=>{
 for(const [impactPolicy,guard,expected] of [["floor-cues-v1",false,"ground-landing"],["floor-cues-v1",true,undefined],[undefined,false,undefined]]) {
   const {m,a,play}=setup("elbow_drop",0,{rules:39,venue:"yard",impactPolicy});
   play(commands.elbow_drop);
   while(a.mode==="mat" && a.age<actions.elbow_drop.contact)play({},guard?{guard:true}:{});
   const hit=m.events.find(e=>e.mat&&e.outcome);
   assert.ok(hit);
   assert.equal(hit.surfaceImpact?.kind,expected);
   assert.equal(hit.surfaceImpact?.material,expected?"yardTurf":undefined);
 }
});
