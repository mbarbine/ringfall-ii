import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,enableOpenRulesExhibition,stepOpenRulesExhibition} from "../src/simulation.js";
import {guidance} from "../src/controls.js";
import {attachCalls} from "../src/call-pad.js";
import {callPanel} from "./call-pad-fixture.js";
import {defenseDecision} from "../src/open-rules-mount-cpu.js";
import {freeMountCue} from "../src/free-mount.js";

function mount(seat,early=[]){
  const m=enableOpenRulesExhibition(createMatch({rules:39,seed:629,ids:["atlas","nova"],
    mode:"singles",venue:"dome",closeStart:true}));
  const a=m.players[seat],b=m.players[1-seat];
  Object.assign(a,{x:0,z:-1.35,angle:0,stamina:100});
  Object.assign(b,{mode:"down",age:30,duration:150,landed:true,x:0,z:.55,angle:0,stamina:90,hp:100});
  const serial=[0,0];
  const press=(f,c)=>c.act?{...c,pressId:++serial[f.slot]}:c;
  const tick=(cmd={},reply={})=>stepOpenRulesExhibition(m,{[seat]:press(a,cmd),[1-seat]:press(b,reply)});
  tick({act:"punch",guard:true});
  for(let t=1;t<=25;t++)tick({act:early[t-1]});
  assert.equal(a.action,"mount");
  assert.ok(a.matPlay.landed);
  return {a,b,m,tick};
}
const closed=(f,id)=>f.inputReceipts.filter(r=>r.pressId===id && r.status!=="queued").map(r=>r.status);
const strikes=m=>m.events.filter(e=>e.mat && e.outcome && e.move.startsWith("mat_"));

for(const seat of [0,1]){
  test("Open Rules settles the actual pounce queue in order, seat "+seat,()=>{
    for(const outcome of ["hit","block","escape","replace","dismount","ownership"]){
      const {a,b,m,tick}=mount(seat,["kick","punch","kick","punch"]);
      assert.equal(a.rideInputs.length,3);
      assert.deepEqual(closed(a,5),["rejected"]);
      const hp=b.hp;
      tick(outcome==="replace"?{act:"slam"}:{});
      assert.ok(a.matPlay.freeStrike);
      tick(outcome==="dismount"?{act:"dodge"}:outcome==="ownership"?{neutral:true}:{},
        outcome==="escape"?{act:"dodge"}:{});
      for(let i=0;i<55;i++)tick({},{guard:outcome==="block"});
      const expected={block:["mat_body_hook"],replace:["mat_elbow"]};
      const moves=strikes(m).map(e=>e.move);
      if(outcome==="hit")assert.ok(/^mat_(left|right)$/.test(moves[1]));
      assert.deepEqual(moves,outcome==="hit"?["mat_body_hook",moves[1],"mat_body_hook"]:expected[outcome]??[]);
      for(const id of [2,3,4])assert.deepEqual(closed(a,id),
        [outcome==="hit" || (outcome==="block" && id===2)?"started":"canceled"],outcome);
      if(outcome==="replace")assert.deepEqual(closed(a,6),["started"]);
      assert.equal(b.hp<hp,outcome==="hit"||outcome==="replace");
      assert.equal(a.rideInputs?.length??0,0);
    }
  });

  test("a fully paid last strike reaches its authored tick once, seat "+seat,()=>{
    for(const [act,cost,delay] of [["punch",4,6],["kick",5,6],["smack",5,6],["slam",8,10],["headbutt",9,12]])
    for(const outcome of ["hit","block","escape"]){
      const {a,b,m,tick}=mount(seat),hp=b.hp;
      a.stamina=cost;
      tick({act});
      assert.equal(a.stamina,0);
      const due=m.tick+delay;
      for(let i=0;i<delay;i++)tick({},{guard:outcome==="block",act:i===0&&outcome==="escape"?"dodge":null});
      assert.deepEqual(strikes(m).map(e=>[e.outcome,e.t]),outcome==="escape"?[]:[[outcome,due]]);
      assert.equal(b.hp<hp,outcome==="hit");
      for(let i=0;i<17;i++)tick();
      assert.deepEqual(closed(a,2),[outcome==="escape"?"canceled":"started"]);
      assert.notEqual(a.mode,"mat");
      assert.ok(a.stamina>=0);
    }
  });
}

test("late freestyle mount prompts and shortcuts follow the next payable beat",()=>{
  const {a,b,m,tick}=mount(0);
  while(a.age<134)tick();
  const panel=callPanel(true),input={keys:{},aim:{}},paint=attachCalls(panel,input);
  const show=()=>paint(m,a,b,guidance(m,a,{}),null,false,false,true);
  a.stamina=9;
  assert.ok(show());
  assert.equal(input.resolveCall("call3").act,"slam");
  assert.equal(input.resolveCall("call4"),undefined,"tick 135 also charges upkeep");
  assert.match(guidance(m,a,{}).cue,/Elbow/);
  assert.equal(guidance(m,a,{}).kick,"Body hook");
  tick(input.resolveCall("call3"));
  assert.equal(a.stamina,0);
  assert.equal(show(),false);
  assert.equal(input.resolveCall("call3"),undefined);
  assert.equal(guidance(m,b,{}).kick,"Kick off");
  for(let i=0;i<5;i++)tick();
  assert.equal(guidance(m,b,{}).kick,"Wait");
  assert.doesNotMatch(freeMountCue(m,1),/Dodge/);
  tick({},{act:"dodge"});
  assert.equal(b.inputReceipts.at(-1).reason,"timing");
  while(a.matPlay?.freeStrike)tick({},{guard:true});
  assert.equal(strikes(m).at(-1).outcome,"block");
  tick();tick();
  assert.equal(guidance(m,b,{}).kick,"Bridge");
  tick({},{act:"kick"});
  assert.ok(a.matPlay.bridge);
});

test("local defender spends the last escape before hold pressure and reacts only to a visible heavy gather",()=>{
  for(const act of ["grapple","slam","headbutt","punch"]){
    const {a,b,m,tick}=mount(1);
    b.stamina=6;
    tick({act});
    const react=act==="grapple"?16:4;
    for(let t=1;t<react;t++){
      const reply=defenseDecision(b,.1);
      assert.equal(reply.act,undefined);
      tick({},reply);
    }
    const state=JSON.stringify(m);
    const reply=defenseDecision(b,.1);
    assert.equal(JSON.stringify(m),state);
    assert.equal(defenseDecision(b,.99).act,undefined);
    if(act==="punch"){assert.deepEqual(reply,{guard:true});continue;}
    assert.equal(reply.act,act==="grapple"?"grapple":"dodge");
    tick({},reply);
    assert.equal(a.mode,"stun");
    assert.equal(b.stamina,0);
    assert.equal(strikes(m).length,0);
  }
});

test("a paid hold lasts to its first pressure beat and an escape can precede it",()=>{
  for(const escape of [false,true]){
    const {a,b,tick}=mount(0);
    a.stamina=9;
    b.stamina=7;
    tick({act:"grapple"});
    for(let n=1;n<18;n++)tick({},{guard:true});
    assert.ok(a.matPlay.freeHold);
    assert.equal(a.stamina,0);
    tick({},escape?{act:"grapple"}:{guard:true});
    assert.equal(a.mode,escape?"stun":"ready");
    assert.equal(b.stamina,escape?1:6);
  }
  const {b,tick}=mount(0);
  b.stamina=7;
  tick({act:"grapple"});
  for(let n=1;n<20;n++)tick({},defenseDecision(b,.1));
  assert.equal(b.stamina,6);
  assert.equal(defenseDecision(b,.1).act,"grapple");
});
