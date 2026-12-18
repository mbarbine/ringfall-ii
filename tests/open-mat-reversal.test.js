import assert from "node:assert/strict";
import test from "node:test";
import {createMatch,enableOpenRulesExhibition,step,stepOpenRulesExhibition} from "../src/simulation.js";
import {freeMountCue} from "../src/free-mount.js";

function exchange(seat,open=true) {
 const m=createMatch({rules:39,mode:"singles",ids:["chad","dale"],venue:"dome",closeStart:true});
 if(open)enableOpenRulesExhibition(m);
 const a=m.players[seat],p=m.players[1-seat];
 Object.assign(a,{x:0,z:-1.35,angle:0,stamina:100});
 Object.assign(p,{mode:"down",age:30,duration:150,landed:true,x:0,z:.55,angle:0,stamina:90,hp:100});
 const seq=[0,0],stamp=(s,cmd)=>cmd.act?{...cmd,pressId:++seq[s]}:cmd;
 const tick=(attack={},defend={})=>(open?stepOpenRulesExhibition:step)(m,{[seat]:stamp(seat,attack),[1-seat]:stamp(1-seat,defend)});
 tick({act:"punch",guard:true});
 assert.equal(a.action,"mount");
 for(let n=0;n<45&&!a.matPlay?.landed;n++)tick({},{guard:!open});
 assert.ok(a.matPlay?.landed);
 return {m,a,p,tick,seq};
}
function blockedFollowup(seat) {
 const x=exchange(seat),{m,a,tick}=x;
 tick({act:"punch"},{guard:true});
 for(let i=0;i<10&&!a.matPlay?.freeCount;i++)tick({},{guard:true});
 assert.ok(m.events.some(e=>e.mat&&e.outcome==="block"&&/^mat_(left|right)$/.test(e.move)));
 return x;
}

test("both seats can earn a standing bridge from a blocked open-mount strike and cancel the next staged attack",()=>{
 for(const seat of [0,1]){
   const {m,a,p,tick,seq}=blockedFollowup(seat),hp=p.hp;
   assert.doesNotMatch(freeMountCue(m,1-seat,true),/Reversal opening/);
   for(let n=0;n<6;n++)tick({},{guard:true});
   assert.match(freeMountCue(m,1-seat,true),/Reversal opening/);
   tick({act:"kick"},{guard:true});
   assert.ok(a.matPlay.freeStrike);
   const press=seq[seat],stamina=p.stamina;
   tick({},{act:"grapple",guard:true});
   assert.ok(a.matPlay.bridge);
   assert.equal(a.matPlay.freeStrike,null);
   assert.equal(p.stamina,stamina-9);
   assert.ok(a.inputReceipts.some(row=>row.pressId===press&&row.status==="canceled"&&row.reason==="reversed"));
   assert.ok(p.inputReceipts.some(row=>row.move==="bridge_escape"&&row.status==="started"));
   for(let n=0;n<32&&a.mode==="mat";n++)tick();
   assert.equal(p.mode,"ready");
   assert.equal(a.mode,"stun");
   assert.equal(p.hp,hp);
   assert.equal(m.events.filter(e=>e.type==="reversal"&&e.slot===1-seat&&e.move==="bridge_escape").length,1);
   assert.ok(!m.events.some(e=>e.move==="mat_body_hook"&&e.outcome),"canceled strike cannot land");
 }
});
test("pounce, timing and stamina do not award a free reversal; ordinary escape remains available",()=>{
 for(const seat of [0,1]){
   const initial=exchange(seat);
   initial.tick({},{act:"grapple",guard:true});
   assert.equal(initial.a.mode,"mat");
   assert.equal(initial.p.inputFeedback?.reason,"timing");
   for(const when of ["early","late","spent"]){
    const {a,p,tick}=blockedFollowup(seat);
    const delay=when==="late"?10:when==="spent"?3:0;
    for(let n=0;n<delay;n++)tick({},{guard:true});
    if(when==="spent")p.stamina=8;
    tick({},{act:"grapple",guard:true});
    assert.equal(a.mode,"mat");
    assert.equal(a.matPlay?.bridge,undefined);
    assert.equal(p.inputFeedback?.reason,when==="spent"?"stamina":"timing");
    tick({},{act:"grapple"});
    assert.equal(a.mode,"stun");
    assert.equal(p.mode,"down");
   }
 }
});
test("ordinary rules39 preserves its authored bridge after guarding the pounce",()=>{
 for(const seat of [0,1]){
  const {m,a,p,tick}=exchange(seat,false);
  assert.ok(a.matPlay.block);
  tick({},{act:"grapple",guard:true});
  assert.ok(a.matPlay.bridge);
  assert.equal(a.matPlay.freestyle,undefined);
  for(let i=0;i<30&&a.mode==="mat";i++)tick();
  assert.equal(a.mode,"stun");assert.equal(p.mode,"ready");
  assert.ok(m.events.some(e=>e.move==="bridge_escape"&&e.slot===1-seat));
 }
});
