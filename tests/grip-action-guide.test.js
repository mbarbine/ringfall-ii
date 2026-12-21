import test from "node:test";
import assert from "node:assert/strict";
import {gripActionGuide} from "../src/grip-action-guide.js";
import {createMatch, step} from "../src/simulation.js";
import {venues} from "../src/league.js";

const keys={Digit1:"throw", KeyE:"action", KeyL:"grapple", KeyR:"corner", KeyQ:"dodge"};
function fixture(slot=0) {
  const m=createMatch({rules:39,mode:"singles",ids:["chad","dale"],venue:"dome",seed:418001,closeStart:true});
  const f=m.players[slot], p=m.players[1-slot], venue=venues.dome;
  Object.assign(f,{x:-.55,z:0,angle:Math.PI/2,mode:"ready",stamina:100,speed:0});
  Object.assign(p,{x:.55,z:0,angle:-Math.PI/2,mode:"ready",stamina:100,speed:0});
  const advance=(act={})=>step(m,{[slot]:{x:0,z:0,...act},[1-slot]:{x:0,z:0}});
  const run=(steps)=>{for(let i=0;i<steps;i++)advance();};
  assert.equal(gripActionGuide(m,f,venue,keys),"");
  advance({act:"grapple",pressId:1});
  assert.equal(f.mode,"grip");
  return {m,f,p,venue,advance,run};
}
test("grip guide names the current binding and does not obscure escape or older rules",()=>{
  const {m,f,p,venue}=fixture();
  const guide=gripActionGuide(m,f,venue,keys);
  assert.match(guide,/FRONT GRIP/); assert.match(guide,/Throw 1 \/ RB\+View/);
  assert.match(guide,/Corner R \/ LT/); assert.match(guide,/switch behind/);
  assert.match(gripActionGuide(m,f,venue,keys,true),/More → Throw/);
  assert.doesNotMatch(gripActionGuide(m,f,{...venue,ring:false},keys,true),/Ropes/);
  assert.equal(gripActionGuide({...m,version:38},f,venue,keys),"");
  assert.equal(gripActionGuide({...m,pin:{}},f,venue,keys),"");
  assert.equal(gripActionGuide(m,p,venue,keys),"");
  p.target=null;
  assert.equal(gripActionGuide(m,f,venue,keys),"");
});
for(const slot of [0,1]) {
  for(const [action,cmd,expect] of [
    ["Throw",{act:"throw"},"throw"],
    ["Slam",{act:"slam"},"throw"],
    ["takedown",{act:"action",guard:true},"throw"],
    ["Ropes",{act:"grapple",run:true,x:-1},"whip"],
    ["Corner",{act:"corner",z:1},"whip"],
  ]) test(`advertised ${action} executes on seat ${slot}`,()=>{
    const {m,f,p,venue,advance,run}=fixture(slot);
    assert.match(gripActionGuide(m,f,venue,keys),new RegExp(action));
    run(16);advance({...cmd,pressId:2});
    if(expect==="whip"){
      for(let i=0;i<12 && p.mode==="held";i++)advance();
      assert.equal(p.mode,"whipped");
      assert.equal(!!p.whip.corner,action==="Corner");
      if(action==="Ropes")assert.ok(p.whip.dx<-.99);
    }
    run(150);
    assert.ok(m.events.some(e=>e.type===expect&&e.slot===slot&&e.target===1-slot&&
      (expect!=="throw"||e.outcome==="hit")),JSON.stringify(m.events.slice(-6)));
    assert.equal(gripActionGuide(m,f,venue,keys),"");
  });
}
test("switching behind changes the guide and rear guard action offers a submission only in singles",()=>{
  const {m,f,venue,advance,run}=fixture();
  run(16);advance({act:"dodge",pressId:2});
  assert.ok(f.rear);
  assert.match(gripActionGuide(m,f,venue,keys,true),/REAR GRIP.*\n[\s\S]*submission/);
  assert.doesNotMatch(gripActionGuide({...m,options:{...m.options,format:"brawl"}},f,venue,keys,true),/submission/);
});

for(const slot of [0,1])test("settled rear switch does not re-anchor a translated pair on seat "+slot,()=>{
  const {f,p,advance,run}=fixture(slot);
  run(23);advance({act:"dodge",pressId:2});run(20);
  assert.ok(f.rear&&f.age>=19&&f.mode==="grip");
  f.x+=.3;p.x+=.3;const x=f.x,z=f.z;
  advance();
  assert.equal(f.mode,"grip");assert.ok(Math.hypot(f.x-x,f.z-z)<.02);
});

for(const slot of [0,1])test("entry-only grip guide advertises zero-stamina Lift and the active Grab mapping on seat "+slot,()=>{
 const {m,f,venue}=fixture(slot);
 m.options.gripPolicy="entry-only-v2";f.stamina=0;
 const custom={...keys,KeyF:"prop"};
 const native=gripActionGuide(m,f,venue,custom);
 assert.match(native,/Lift F \/ R3/);
 assert.match(native,/Grab releases L \/ X/);
 assert.match(native,/Throw 1 \/ RB\+View/);
 assert.match(gripActionGuide(m,f,venue,custom,false,true),/Grab to throw L \/ X/);
 assert.match(gripActionGuide(m,f,venue,custom,true),/More → Gear \(Lift\)/);
});
