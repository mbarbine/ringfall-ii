// tests/exchange.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch, step, canCover, HZ} from "../src/simulation.js";
import {packFrame, readFrame} from "../src/broadcast.js";
import {frameAngle} from "../src/director.js";
import {exchangeLabel} from "../src/exchange.js";

function approach(m, style, seat=0) {
  const a=m.players[seat], b=m.players[1-seat];
  if (m.lock) return {act:"action"};
  if (m.pin) return {};
  if (a.mode==="grip") {
    // One release press. Additional presses now deliberately request
    // inside strikes. Preserve the original tape on historical rules.
    if (style==="pin") return m.version>=30 && a.commit?{}:{act:m.version>=39?"throw":m.version>=37?"grapple":"kick"};
    return a.rear ? {guard:true,act:"action"} : {act:"dodge"};
  }
  if (canCover(m,a,b)) return {act:"action"};
  const d=Math.hypot(b.x-a.x,b.z-a.z);
  const move=d>1.08?{x:(b.x-a.x)/d,z:(b.z-a.z)/d,run:true}:{};
  // Enter a tie from a walk. At sprint speed Grab calls a spear.
  if(m.version>=32 && d<2.05)move.run=false;
  if (d<=1.1) move.act="grapple";
  return move;
}

test("the two live opening exploits still replay in rules 8 but release both seats in regulation",()=>{
  for (const [style,tick,event] of [["lock",257,"escape"],["pin",318,"near-fall"]]) {
    const options={rules:25,seed:1,venue:"backstage"};
    const archive=createMatch({...options,rules:8});
    while(!archive.result && archive.tick<360) step(archive,[approach(archive,style),{}]);
    assert.equal(archive.tick,tick);
    assert.equal(archive.result.method,style==="pin"?"Pinfall":"Submission");
    assert.ok(archive.players[1].hp>=96);
    for (const mode of ["online","singles"]) for (const seat of [0,1]) {
      const m=createMatch({...options,mode});
      while(m.tick<600 && !m.result && !m.events.some(e=>e.type===event)) {
        const input=approach(m,style,seat);
        step(m,seat?[{},input]:[input,{}]);
      }
      assert.equal(m.result,null);
      assert.ok(m.events.some(e=>e.type===event),m.events.map(e=>e.type).join(" "));
      assert.ok(m.players[1-seat].hp<100);
    }
    const worn=createMatch(options);
    worn.tick=30*HZ;
    worn.players[1].hp=39;
    while (!worn.result && worn.tick<30*HZ+360) step(worn,[approach(worn,style),{}]);
    assert.equal(worn.result?.method,archive.result.method);
  }
});

test("full bouts with an idle seat, button mashing or repeated grapples last 30 to 300 game seconds",()=>{
  const seeds=process.env.FRWF_FULL_CARD==="1" ? Array.from({length:50},(_,i)=>i+1) : [1,8,11,31,49];
  for (const style of ["idle","punch","kick","pin","lock"]) for (const seed of seeds) {
    const m=createMatch({venue:"backstage",seed});
    while (!m.result && m.tick<m.limit) {
      const cmd=["pin","lock"].includes(style) ? approach(m,style) :
        style==="idle" || m.tick%9 ? {} : {act:style};
      step(m,[cmd]);
    }
    assert.ok(m.result && m.tick>=30*HZ && m.tick<=300*HZ, [style,seed,m.tick].join(" / "));
  }
});

function pair(distance=1.1,rules) {
  const m=createMatch({rules});
  m.players[0].x=-distance/2;
  m.players[1].x=distance/2;
  return m;
}

test("a jab, guard, dodge, whiff and failed grab each resolve once, with matching online feedback",()=>{
  let direct;
  for (const [outcome,range,act,reply] of [
    ["hit",1.1,"punch","Landed"],["block",1.1,"punch","Blocked"],
    ["short",3,"punch","Out of reach"],["evade",1.1,"punch","Dodged"],
    ["miss",2,"grapple","Miss"]
  ]) {
    const m=pair(range), [a,b]=m.players;
    for(let i=0;i<60;i++) {
      const defense=outcome==="block"?{guard:true}:outcome==="evade"&&i===4?
        {act:"dodge"}:act==="grapple"?{x:-1,run:true}:{};
      step(m,[i?{}:{act},defense]);
      if (i<8) assert.equal(b.hp,100);
      if (m.events.at(-1)?.t===m.tick) {
        const snapshot=readFrame(pair(),JSON.parse(JSON.stringify(packFrame(m))));
        assert.equal(snapshot.players[0].hit,a.hit);
        assert.equal(snapshot.events.at(-1).outcome,outcome);
      }
    }
    const contacts=m.events.filter(e=>e.outcome);
    assert.equal(contacts.length,1);
    const [e]=contacts;
    assert.equal(e.outcome,outcome);
    assert.equal(e.loss,Math.round((100-b.hp)*100)/100);
    assert.ok(exchangeLabel(e,0).startsWith(reply+" · "));
    assert.equal(a.hits,Number(outcome==="hit"));
    if (outcome==="hit") direct=e.loss;
    else {
      assert.ok(!a.combo);
      if (outcome==="block") assert.ok(e.loss>0 && e.loss<=direct*.2+.01);
      else assert.equal(b.hp,100);
    }
  }
});

test("four buffered neutral follow-ups actually contact, and a block breaks the link",()=>{
  for (const [first,second,id] of [["punch","punch","rail_cross"],["punch","kick","step_kick"],
    ["kick","punch","shovel_hook"],["kick","kick","arc_kick"]]) {
    const m=pair(),a=m.players[0];
    step(m,[{act:first},{}]);
    while(!a.confirmed && m.tick<24) step(m,[{},{}]);
    assert.ok(a.confirmed);
    step(m,[{},{}]);
    step(m,[{act:second},{}]);
    while(m.tick<60) step(m,[{},{}]);
    const hits=m.events.filter(e=>e.outcome==="hit");
    assert.equal(hits.length,2);
    assert.equal(hits[1].move,id);
    assert.equal(hits[1].t-hits[0].t,({rail_cross:12,step_kick:15,shovel_hook:13,arc_kick:16})[id]);
  }
  const guard=pair();
  for(let i=0;i<60;i++) step(guard,[i===0||i===12?{act:"punch"}:{},{guard:true}]);
  assert.ok(guard.events.every(e=>e.move!=="rail_cross"));
});

test("a standing signature deals damage only after the lift finishes and can be evaded",()=>{
  for (const dodge of [false,true]) {
    const m=pair(), [a,b]=m.players;
    a.hype=100;
    let lifted=false;
    for (let i=0;i<140;i++) {
      step(m,[i?{}:{act:"action"},i===4 && dodge?{act:"dodge"}:{}]);
      if (b.mode==="thrown") {
        assert.equal(a.mode,"throw");
        assert.equal(b.hp,100);
        lifted=true;
      }
    }
    assert.equal(lifted,!dodge);
    assert.equal(b.hp<100,!dodge);
    assert.deepEqual(m.events.filter(e=>e.outcome).map(e=>e.type),[dodge?"miss":"signature"]);
  }
});

test("top rope Grab commits to a splash, with a real penalty when the target moves",()=>{
  for(const evade of [false,true]) {
    const m=pair(),[a,b]=m.players;
    Object.assign(a,{x:-5.35,z:-3.95});
    Object.assign(b,{x:-2.65,z:-1.45});
    step(m,[{act:"action"},{}]);
    for(let i=0;i<33;i++) step(m,[{},{}]);
    step(m,[{act:"grapple"},{}]);
    assert.equal(a.action,"frog_splash");
    for(let i=0;i<38;i++)step(m,[{},evade?{x:-1,z:1,run:true}:{}]);
    assert.ok(m.events.some(e=>e.type===(evade?"dive-miss":"dive-hit")));
    assert.equal(b.hp===100,evade);
    assert.equal(m.events.filter(e=>e.outcome).length,1);
    if(evade) assert.ok(a.airFrom.miss && a.hp<100 && a.poise<100);
  }
});

test("the Ringside camera stays on one side during a crossover and after elimination",()=>{
  const eye={set(x,y,z){Object.assign(this,{x,y,z})}};
  const target={set(){}};
  const [a,b]=pair().players;
  a.z=1; b.z=-1; b.x=0;
  const positions=[];
  for (const x of [-.01,0,.01]) {
    a.x=x;
    frameAngle("Ringside",eye,target,[a,b],0,0,4);
    assert.ok(eye.z>0);
    positions.push(eye.x);
  }
  assert.ok(Math.abs(positions[0]-positions[2])<.25);
  frameAngle("Ringside",eye,target,[a],0,0,4);
  assert.ok(eye.z>0 && Number.isFinite(eye.x));
});

test("stick choices override automatic finishes, including a sprinting uppercut",()=>{
  for(const [act,x,z,move] of [
    ["punch",0,-1,"uppercut"],["punch",1,-1,"uppercut"],
    ["punch",-1,1,"shovel_hook"],["punch",1,1,"heavy"],
    ["kick",-1,-1,"crescent_kick"],["kick",1,-1,"axe_kick"],
    ["kick",-1,1,"sweep_kick"],["kick",1,1,"low_shin_kick"]
  ]) {
    const m=pair(),a=m.players[0];
    a.combo={target:1,until:80,code:act==="punch"?"KK":"PP"};
    if (move==="uppercut") a.runTicks=24;
    step(m,[{act,x,z},{}]);
    assert.equal(a.action,move);
  }
});

test("one inside strike, a queued release and a live counter share the same hold",()=>{
  for(const rules of [22,23])for (const act of ["kick","punch"]) for(const reply of ["hit","block","reverse"]) {
    const m=pair(1.1,rules);
    for(let t=0;t<55;t++) {
      const owner=t===0?{act:"grapple"}:t===9?{act,guard:true}:t===15?{act:"action"}:{};
      const other=reply==="block"?{guard:true}:reply==="reverse"&&t===12?{act:"grapple",guard:true}:{};
      step(m,[owner,other]);
      if(t===11) assert.deepEqual(readFrame(pair(),packFrame(m)).players[0].inside,m.players[0].inside);
    }
    if(reply==="reverse") {
      assert.deepEqual(m.events.map(e=>e.type),["grip","reversal"]);
      assert.equal(m.players[1].hp,100);
    } else {
      const [hold,contact,lift]=m.events;
      assert.equal(hold.type,"grip");
      assert.equal(contact.t,act==="kick"?26:22);
      assert.equal(contact.outcome,reply);
      assert.equal(contact.loss>0,reply==="hit");
      assert.equal(lift.type,"lift");
      // A rules 23 block reserves all 16 response ticks before the lift.
      assert.equal(lift.t,rules>=23 && reply==="block"?contact.t+17:act==="kick"?41:35);
    }
  }
});
