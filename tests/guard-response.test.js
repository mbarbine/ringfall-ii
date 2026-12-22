// tests/guard-response.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step} from "../src/simulation.js";
import {guardEvasion,guardPolicy} from "../src/guard-response.js";
import {guardMotion} from "../src/guard-motion.js";
import {venues} from "../src/league.js";
import {returnOpen} from "../src/parry.js";
import {setupGuardTake,guardCases} from "../tools/guard-take.mjs";

const expected={cover:"block",check:"parry",redirect:"parry",parry:"parry",duck:"miss",slip:"miss"};
const finish=(take,left)=>{
  while(take.m.tick<take.impact)take.respond(left);
  const [event]=take.m.events;
  assert.equal(take.m.events.length,1);
  assert.equal(event.t,take.impact);
  return event;
};

test("both seats distinguish held, timed, redirected, checked and evaded strikes, one resolution each",()=>{
  for(const seat of [0,1])for(const row of guardCases){
    const take=setupGuardTake(row,{seat});
    const {m,a,b,impact,advance}=take;
    const hp=b.hp,start=a.action;
    const event=finish(take);
    assert.equal(start,row[0]);
    assert.equal(event.move,start);
    assert.equal(event.type,expected[row[1]]);
    if(event.type==="block"){
      assert.ok(b.hp<hp);
      assert.equal(returnOpen(m,b,a),false);
    }else{
      assert.equal(b.hp,hp);
      assert.equal(b.blocks,event.type==="miss"?0:1);
    }
    if(row[1]==="check")assert.equal(b.guardContact.check,true);
    if(row[1]==="redirect")assert.ok(b.guardContact.redirect);
    if(event.type==="miss"){
      assert.equal(event.outcome,"evade");
      assert.equal(!!event.duck,row[1]==="duck");
      assert.equal(b.guardContact.evaded,true);
    }
    while(m.tick<impact+10)advance({});
    assert.equal(m.events.length,1);
    if(row[1]==="duck")assert.ok(Math.abs(b.z)<.001);
    if(row[1]==="slip")assert.ok(b.z>.38);
  }
});

test("one fresh Guard press uses the fighter-relative line on ticks 3–6 and preserves late catches",()=>{
  for(const rotation of [0,Math.PI/2,Math.PI,-Math.PI/2])for(const left of [1,2,3,4,5,6,7,8]){
    for(const index of [2,3]){
      const t=setupGuardTake(guardCases[index],{rotation});
      const e=finish(t,left);
      const evasive=left>=3 && left<=6;
      assert.equal(e.type,evasive?"miss":"parry",JSON.stringify({rotation,left,index}));
      if(evasive)assert.equal(t.b.guardContact.duck,index===2);
    }
  }
});

test("a confirmed duck or slip can queue one return, without giving a duck lateral travel",()=>{
  for(const seat of [0,1])for(const i of [2,3])for(const act of ["punch","kick","grapple"]){
    const t=setupGuardTake(guardCases[i],{seat});
    const {m,b,advance}=t;
    finish(t);
    advance({act,pressId:31});
    advance({act:"kick",pressId:32});
    while(m.tick<t.impact+10)advance({});
    assert.equal(b.action,({punch:"return_high_cross",kick:"return_sweep_kick",grapple:"arm_drag"})[act]);
    assert.deepEqual(b.inputReceipts.map(r=>r.status),["queued","rejected","started"]);
    if(act!=="grapple")assert.equal(!!b.attackEntry.lateral,i!==2);
    assert.equal(b.weaveReply,null);
  }
});

test("rapid taps keep ordinary cover without refreshing the timed catch or stealing a strike",()=>{
  const m=createMatch({mode:"singles",guardPolicy,ids:["chad","dale"]});
  const [f]=m.players;
  for(let i=0;i<30;i++){
    step(m,{0:{guard:i%5===0},1:{}});
    assert.equal(f.guard,true);
    assert.equal(f.lastGuard,1);
    if(i>=8)assert.equal(f.guardStart,null);
  }
  step(m,{0:{guard:true},1:{}});
  assert.equal(f.guardStart,31);
  step(m,{0:{act:"punch",pressId:1},1:{}});
  assert.equal(f.mode,"attack");
  assert.equal(f.guardStart,null);
  assert.equal(f.coverUntil,undefined);
});

test("no automatic evasion on a body or rising shot, a held button, or a restricted lane",()=>{
  for(const index of [3,5,8,10]){
    const row=[...guardCases[index]];row[1]="duck";
    const t=setupGuardTake(row);
    assert.notEqual(finish(t).outcome,"evade");
  }
  const t=setupGuardTake(guardCases[0]);
  while(t.m.tick<t.impact)t.advance({guard:true,x:1});
  assert.equal(t.m.events[0].type,"block");

  const {m,a,b,impact,advance}=setupGuardTake(guardCases[3]);
  while(m.tick<impact-5)advance({});
  const f={...b,guard:true,guardStart:m.tick},cmd={guard:true,z:1,x:0};
  assert.equal(guardEvasion(m,f,a,cmd).duck,false);
  for(const opt of [{guard:false},{stamina:7},{guardStart:m.tick-1},{launch:true},{runTicks:22},
    {wire:{}},{outside:true},{mode:"down"},{angle:Math.PI/2}])
    assert.equal(guardEvasion(m,{...f,...opt},a,cmd),null);
  for(const opt of [{cpu:true},{act:"kick"},{neutral:true},{z:.5},{guard:false}])
    assert.equal(guardEvasion(m,f,a,{...cmd,...opt}),null);
  for(const opt of [{target:0},{flight:{}},{hit:true},{outside:true},{x:-2}])
    assert.equal(guardEvasion(m,f,{...a,...opt},cmd),null);
  const z=venues.dome.z-.7;
  assert.equal(guardEvasion(m,{...f,z},{...a,z},cmd),null);
});

test("unmarked cards retain the previous catch, and no guard option leaks into other formats",()=>{
  const take=setupGuardTake(guardCases[2],{policy:null});
  assert.equal(finish(take).type,"parry");
  assert.equal(take.b.guardContact.read,undefined);
  for(const mode of ["tag","royale","gauntlet"])
    assert.equal(createMatch({mode,guardPolicy}).options.guardPolicy,undefined);
});

test("response variation is strike-stable and never draws gameplay randomness or changes damage",()=>{
  const samples=new Set();
  for(const seed of [1,4,7,12]){
    const t=setupGuardTake(guardCases[0],{seed});
    const style={tempo:1,lead:1};
    const pose=()=>guardMotion(t.m,t.b,t.a,style);
    const initial=pose().variation;
    const before=structuredClone(t.m);
    assert.deepEqual(pose(),pose());
    assert.deepEqual(t.m,before);
    finish(t);
    assert.equal(pose().variation,initial);
    assert.equal(guardMotion(t.m,t.b,t.a,style,true).variation,0);
    samples.add(initial);
    const old=setupGuardTake(guardCases[0],{seed,policy:null});
    finish(old);
    assert.deepEqual(t.m.events,old.m.events);
    for(const key of ["stamina","hp","poise","blocks"])assert.equal(t.b[key],old.b[key]);
  }
  assert.equal(samples.size,4);
});
