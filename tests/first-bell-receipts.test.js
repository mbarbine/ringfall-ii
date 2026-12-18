// tests/first-bell-receipts.test.js
import assert from "node:assert/strict";
import test from "node:test";
import {createMatch,step} from "../src/simulation.js";
import {gripThrow} from "../src/grip-intent.js";
import {moves,balance} from "../src/league.js";
import {cancelPresses} from "../src/command-queue.js";

function observed(m) {
  const log=m.players.map(()=>new Map());
  return {
    step(commands) {
      step(m,commands);
      for(const f of m.players)for(const row of f.inputReceipts??[])log[f.slot].set(row.seq,row);
    },
    terminal(seat,id) {
      return [...log[seat].values()].filter(row=>row.pressId===id &&
        ["started","rejected","canceled","expired"].includes(row.status));
    }
  };
}

test("ten physical kicks keep ten terminal identities and an eleventh cannot exceed the active phrase",()=>{
  for(const seat of [0,1]) {
    const m=createMatch({rules:39,closeStart:true}),f=m.players[seat],p=m.players[1-seat],watch=observed(m);
    for(let t=0;t<375;t++) {
      const cmd=t<11?{act:"kick",pressId:t+1}:{};
      watch.step({[seat]:cmd,[1-seat]:{guard:true}});
      if(t===9)assert.equal(f.pendingPresses.length,9);
      assert.ok(f.pendingPresses.length<=9);
      assert.ok(f.inputReceipts.length<=16);
    }
    assert.equal(f.kicks,10);assert.equal(p.blocks,10);assert.equal(f.pendingPresses.length,0);
    for(let id=1;id<=10;id++)assert.deepEqual(watch.terminal(seat,id).map(row=>row.status),["started"]);
    assert.deepEqual(watch.terminal(seat,11).map(row=>[row.status,row.reason]),[["rejected","queue-full"]]);
  }
});

test("a real cutter-to-mount phrase keeps each landing and mounted press through success or neutral cancellation",()=>{
  for(const cancel of [false,true]) {
    const m=createMatch({rules:39,closeStart:true}),watch=observed(m);
    for(let i=0;i<195;i++) {
      const cmd=i===0?{act:"jump",pressId:1}:i===4?{act:"grapple",pressId:2}:
        i===73?{act:"punch",guard:true,pressId:3}:
        i>=74&&i<=76?{act:i===75?"kick":"punch",pressId:i-70}:
        cancel&&i===80?{neutral:true}:{};
      watch.step([cmd,{}]);
      if(i===19)assert.equal(m.players[0].actionPressId,2);
      if(i===77) {
        const queued=m.players[0].groundPress;
        assert.equal(queued.pressId,3);
        assert.deepEqual(queued.ride.map(press=>press.pressId),[4,5,6]);
      }
    }
    const hits=m.events.filter(e=>e.outcome==="hit");
    assert.equal(hits[0].move,"bell_cutter");
    assert.equal(hits.length,cancel?1:5);
    for(let id=3;id<=6;id++)assert.deepEqual(watch.terminal(0,id).map(row=>row.status),[cancel?"canceled":"started"]);
    if(!cancel) {
      assert.deepEqual(hits.map(e=>e.t),[73,122,142,163,184]);
      assert.equal(hits.at(-1).label,"Thunder Roll");
      assert.equal(hits.at(-1).mark,true);
    }
    for(let t=0;t<20;t++)watch.step([{},{}]);
    assert.equal(m.players[0].groundPress,undefined);assert.equal(m.players[0].rideInputs,undefined);
  }
});

test("a defender's block closes later mounted IDs without acquiring the attacker's receipt namespace",()=>{
  const m=createMatch({rules:39,closeStart:true}),watch=observed(m);
  for(let i=0;i<195;i++) {
    const cmd=i===0?{act:"jump",pressId:1}:i===4?{act:"grapple",pressId:2}:
      i===73?{act:"punch",guard:true,pressId:3}:
      i>=74&&i<=76?{act:i===75?"kick":"punch",pressId:i-70}:{};
    watch.step([cmd,{guard:i===141}]);
  }
  assert.equal(m.events.filter(e=>e.mat&&e.outcome==="block").length,1);
  assert.deepEqual(watch.terminal(0,4).map(row=>row.status),["started"]);
  for(const id of [5,6])assert.deepEqual(watch.terminal(0,id).map(row=>[row.status,row.reason]),[["canceled","blocked"]]);
  assert.deepEqual(m.players[1].inputReceipts,[]);
  assert.equal(m.events.some(e=>e.mountFinish),false);
});

test("Guard plus dedicated Throw acquires a real tie and retains its guarded release in both seats",()=>{
  for(const seat of [0,1])for(const x of [0,1]) {
    const m=createMatch({rules:39,mode:"online",ids:["chad","dale"]}),f=m.players[seat],p=m.players[1-seat];
    Object.assign(f,{x:-.55,z:0,angle:Math.PI/2,hype:100});
    Object.assign(p,{x:.55,z:0,angle:-Math.PI/2});
    const energy=f.stamina;
    const watch=observed(m),cmd={act:"throw",guard:true,x,z:0,pressId:1};
    watch.step({[seat]:cmd,[1-seat]:{}});
    assert.equal(f.mode,"grip");assert.equal(p.mode,"held");
    assert.ok(Math.abs(f.stamina-(energy-10-balance.block.holdDrainPerSecond/60))<1e-9);
    assert.equal(f.commit.act,"throw");assert.equal(f.commit.guard,true);
    assert.equal(m.events.some(e=>e.move==="headbutt"),false);
    const due=f.gripReadyAt,expected=gripThrow(m,f,p,cmd);
    while(m.tick<due-1) {
      watch.step([{},{}]);
      assert.equal(f.mode,"grip");assert.equal(p.hp,100);
    }
    const before=f.stamina;
    watch.step([{},{}]);
    assert.equal(f.mode,"throw");assert.equal(f.action,expected);assert.equal(f.hype,100);
    assert.ok(Math.abs(before-f.stamina-moves[expected].staminaCost)<1e-9);
    assert.equal(f.actionPressId,1);
    assert.deepEqual(watch.terminal(seat,1).map(row=>row.status),["started"]);
  }
});

test("ownership cancellation closes every queued ground press and leaves a fresh seat no hidden ride",()=>{
  const m=createMatch({rules:39,closeStart:true}),f=m.players[0],watch=observed(m);
  for(let i=0;i<=77;i++)watch.step([i===0?{act:"jump",pressId:1}:i===4?{act:"grapple",pressId:2}:
    i===73?{act:"punch",guard:true,pressId:3}:i>=74?{act:i===75?"kick":"punch",pressId:i-70}:{},{}]);
  cancelPresses(f,m.tick,"ownership");
  assert.equal(f.groundPress,undefined);assert.equal(f.rideInputs,undefined);
  for(let id=3;id<=7;id++)assert.equal(f.inputReceipts.filter(row=>row.pressId===id&&row.status==="canceled").length,id===7?0:1);
  assert.equal(f.inputReceipts.find(row=>row.pressId===7&&row.status==="rejected")?.reason,"queue-full");
  for(let t=0;t<140;t++)watch.step([{},{}]);
  assert.equal(m.events.filter(e=>e.outcome==="hit").length,1);
});

test("the interrupted opening Kick has a moving frame before a nine-tick catch-up ends",()=>{
  const match=createMatch({rules:39,seed:2,closeStart:true});
  const frames=[];
  for(let tick=1;tick<=9;tick++){
    step(match,{0:tick===1?{act:"kick",pressId:1}:{}});
    const {mode,age,strikeKey,actionStart}=match.players[0];
    frames.push({mode,age,strikeKey,actionStart});
  }
  assert.deepEqual(frames[1],{mode:"attack",age:1,strikeKey:"K",actionStart:1});
  assert.equal(frames[8].mode,"stun");
  assert.equal(frames[8].strikeKey,null);
});
