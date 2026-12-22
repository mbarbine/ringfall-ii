// tests/ground-strikes.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,step} from "../src/simulation.js";
import {actions,previewMatEntry} from "../src/mat-exchange.js";
import {groundStrikes,groundStrikePolicy} from "../src/ground-strikes.js";
import {groundEventFeedback} from "../src/ground-move-catalog.js";
import {groundedDefenseCue} from "../src/grounded-defense-cue.js";
import {moves} from "../src/league.js";

function fixture(seat,options={mode:"singles",groundStrikes:groundStrikePolicy}){
  const m=createMatch({...options,ids:seat?["dale","chad"]:["chad","dale"],seed:17});
  const a=m.players[seat],b=m.players[1-seat];
  Object.assign(a,{x:-.93,z:-.65,angle:Math.PI/2,stamina:100});
  Object.assign(b,{mode:"down",age:30,duration:180,landed:true,x:0,z:.55,angle:0,stamina:90,hp:100});
  return {m,a,b,advance:(cmd={},defense={})=>step(m,{[seat]:cmd,[1-seat]:defense})};
}

const calls={ground:{x:1},ground_punch:{},ground_head_bop:{z:-1}};
for(const [id,direction] of Object.entries(calls))for(const seat of [0,1]){
  test(id+" · seat "+(seat+1)+" · one paid edge, one result, replay and recovery",()=>{
    const cmd={act:"throw",pressId:21,...direction},def=actions[id];
    assert.equal(def,groundStrikes[id]);
    assert.equal(def.damage,moves[id].damage);
    for(const outcome of ["hit","block","evade"]){
      const {m,a,b,advance}=fixture(seat);
      const replay=fixture(seat,JSON.parse(JSON.stringify(m.options)));
      const original=structuredClone(m);
      assert.equal(previewMatEntry(m,a,b,cmd).id,id);
      assert.deepEqual(m,original);
      advance(cmd);
      replay.advance(cmd);
      assert.equal(a.stamina,100-moves[id].staminaCost);
      assert.deepEqual(a.inputReceipts.map(r=>[r.pressId,r.status,r.move]),[[21,"started",id]]);
      assert.equal(groundedDefenseCue(m,b).kind,"roll");
      for(let t=1;t<90&&a.mode==="mat";t++){
        const reply=outcome==="block"&&t===def.contact?{guard:true}:
          outcome==="evade"&&t===def.contact-6?{act:"kick"}:{};
        advance({},reply);
        replay.advance({},reply);
      }
      assert.deepEqual([a.mode,b.mode],["ready","down"]);
      const results=m.events.filter(e=>e.outcome);
      assert.equal(results.length,1);
      const [event]=results;
      assert.deepEqual([event.move,event.zone,event.outcome,event.t],[id,def.zone,outcome,1+def.contact]);
      assert.equal(b.hp<100,outcome==="hit");
      assert.equal(b.blocks,Number(outcome==="block"));
      assert.equal(!!groundEventFeedback(event),outcome==="hit");
      assert.deepEqual(replay.m.events,m.events);
      assert.deepEqual(replay.m.players,m.players);
    }
  });
}

test("throw remains unchanged on prior cards, in other modes and outside a legal mat opening",()=>{
  for(const mode of ["training","gauntlet","tag","royale"])
    assert.equal(createMatch({mode,groundStrikes:groundStrikePolicy}).options.groundStrikes,undefined);
  const legacy=fixture(0,{mode:"singles"});
  legacy.advance({act:"throw"});
  assert.equal(legacy.a.action,"grapple_miss");
  for(const change of [
    ({a})=>a.stamina=11,({b})=>b.wake=true,({b})=>b.age=178,
    ({a})=>a.x=-2.3,({b})=>b.outside=true,({b})=>b.matSafeUntil=30,
    ({m})=>m.objects.find(o=>o.kind==="chair").owner=0
  ]){
    const fx=fixture(0);
    change(fx);
    const cmd={act:"throw"};
    assert.ok(!previewMatEntry(fx.m,fx.a,fx.b,cmd));
    fx.advance(cmd);
    assert.notEqual(fx.a.mode,"mat");
    assert.equal(fx.b.hp,100);
  }
  for(const input of [{guard:true},{run:true},{neutral:true},{x:NaN}]){
    const {m,a,b}=fixture(0);
    assert.ok(!previewMatEntry(m,a,b,{...input,act:"throw"}));
  }
});

test("normal and steered standing throws remain identical with or without the mat policy",()=>{
  for(const x of [-1,0,1]){
    const old=fixture(0,{mode:"singles"}),live=fixture(0);
    for(const {b,advance} of [old,live]){
      Object.assign(b,{mode:"ready",landed:false,x:0,z:-.65,age:0,angle:-Math.PI/2});
      advance({act:"throw",x});
      for(let t=0;t<155;t++)advance();
    }
    assert.deepEqual(live.m.players,old.m.players);
    assert.deepEqual(live.m.events,old.m.events);
    assert.ok(live.m.events.some(e=>e.type==="throw"));
  }
});
