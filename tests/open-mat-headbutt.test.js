// tests/open-mat-headbutt.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {createMatch,enableOpenRulesExhibition,step,stepOpenRulesExhibition} from "../src/simulation.js";
function exchange(seat,open=true){
 const m=createMatch({rules:39,mode:"singles",ids:["chad","dale"],venue:"dome",closeStart:true});
 if(open)enableOpenRulesExhibition(m);
 const a=m.players[seat],p=m.players[1-seat];
 Object.assign(a,{x:0,z:-1.35,angle:0,stamina:100});
 Object.assign(p,{mode:"down",age:30,duration:150,landed:true,x:0,z:.55,angle:0,stamina:90,hp:100});
 const seq=[0,0],stamp=(s,cmd)=>cmd.act?{...cmd,pressId:++seq[s]}:cmd;
 const tick=(attack={},defend={})=>(open?stepOpenRulesExhibition:step)(m,{[seat]:stamp(seat,attack),[1-seat]:stamp(1-seat,defend)});
 tick({act:"punch",guard:true});
 for(let n=0;n<45&&!a.matPlay?.landed;n++)tick();
 assert.equal(a.action,"mount");assert.ok(a.matPlay?.landed);
 return {m,a,p,tick,seq};
}
test("explicit mounted headbutt resolves in both seats and ordinary matches cannot use it",()=>{
 for(const seat of [0,1])for(const guard of [false,true]){
  const {m,a,p,tick,seq}=exchange(seat),hp=p.hp;
  tick({act:"headbutt"},{guard});const press=seq[seat];
  assert.equal(a.matPlay.freeStrike.move,"mat_headbutt");
  assert.equal(a.matPlay.freeStrike.at-a.age,12);
  for(let i=0;i<12;i++)tick({},{guard});
  const hit=m.events.findLast(e=>e.move==="mat_headbutt"&&e.outcome);
  assert.equal(hit?.outcome,guard?"block":"hit");assert.equal(hit.zone,"head");
  assert.equal(p.hp<hp,!guard);
  assert.equal(a.inputReceipts.filter(r=>r.pressId===press&&r.status==="started").length,1);
  const normal=exchange(seat,false);normal.tick({act:"headbutt"});
  for(let i=0;i<24;i++)normal.tick();
  assert.ok(!normal.m.events.some(e=>e.move==="mat_headbutt"));
 }
});
