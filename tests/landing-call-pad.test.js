import {callPanel} from "./call-pad-fixture.js";
import test from "node:test";
import assert from "node:assert/strict";
import {attachCalls,callChoices} from "../src/call-pad.js";
import {createMatch,step} from "../src/simulation.js";
import {clearLocalLandingCall,pendingLandingCall,releaseLocalLandingCall} from "../src/local-landing-reservation.js";

const labels=["Leg drop","Mount","Plunge","Senton"];
const moves=["leg_drop","mount","head_plunge","senton"];
const displayed=(m,f,p,guard=false,enabled=true)=>callChoices(m,f,p,{},guard,false,enabled);
function fixture(seat,wide=false) {
 const m=createMatch({ids:["chad","dale"],seed:418001,venue:"dome",mode:"singles",closeStart:true});
 const f=m.players[seat],p=m.players[1-seat];
 Object.assign(f,{x:-.55,z:0,angle:Math.PI/2,mode:"ready",speed:0,vx:0,vz:0,stamina:100});
 Object.assign(p,{x:.55,z:0,angle:-Math.PI/2,mode:"ready",speed:0,vx:0,vz:0,stamina:100});
 const tick=(cmd={})=>step(m,{[seat]:cmd,[1-seat]:{}});
 if(seat===0&&!wide){
   tick({act:"grapple",pressId:1});
   tick({act:"throw",pressId:2});
 } else tick({act:"slam",pressId:1});
 function until(left){
   for(let n=0;n<100&&!(f.mode==="throw"&&f.duration-f.age<=left);n++)tick();
   assert.equal(f.mode,"throw");
   assert.equal(f.duration-f.age,left);
 }
 return {m,f,p,tick,until};
}
function pad(){
 const root=callPanel(),{buttons}=root,input={aim:{},keys:{}};
 const render=attachCalls(root,input);
 return {buttons,root,input,paint:(m,f,p)=>render(m,f,p,{},false,false,true)};
}
test("the local pad accepts an early reservation and marks both the reservation and engine queue",()=>{
 const {m,f,p,tick,until}=fixture(1),ui=pad();
 until(30);
 assert.equal(ui.paint(m,f,p),true);
 assert.equal(ui.root.hasAttribute("data-landing"),true);
 assert.deepEqual(ui.buttons.map(x=>x.textContent),labels);
 assert.ok(ui.buttons.every(x=>!x.disabled));
 const send=(input={})=>tick(releaseLocalLandingCall(m,f,p,input));
 send({...ui.input.resolveCall("call4"),pressId:3});
 assert.equal(f.afterThrow,undefined);
 assert.equal(pendingLandingCall(m,f)?.act,"fly");
 ui.paint(m,f,p);
 assert.equal(ui.buttons[3].hasAttribute("aria-pressed"),true);
 while(f.duration-f.age>15)send();
 assert.equal(f.afterThrow,undefined);
 assert.equal(ui.paint(m,f,p),true);
 assert.ok(ui.buttons.every(x=>!x.disabled));
 ui.input.aim.guard=true;
 assert.equal(ui.input.resolveCall("call4"),undefined,"guard wins even before the next paint");
 ui.input.aim.guard=false;
 send();
 assert.equal(f.afterThrow.cmd.act,"fly");
 assert.equal(f.afterThrow.cmd.pressId,3);
 assert.equal(pendingLandingCall(m,f),null);
 ui.paint(m,f,p);
 assert.equal(ui.buttons[3].hasAttribute("aria-pressed"),true);
 tick({guard:true});
 assert.equal(f.afterThrow,undefined);
 assert.ok(f.inputReceipts.some(r=>r.pressId===3&&r.status==="canceled"));
});
test("no offer for a wide landing or a broken pair; low stamina hides expensive moves",()=>{
 const wide=fixture(0,true);wide.until(15);
 assert.equal(wide.f.action,"estrela_whirl");
 assert.deepEqual(displayed(wide.m,wide.f,wide.p),[]);
 const {m,f,p,until}=fixture(1);until(15);
 assert.deepEqual(displayed(m,f,p,true),[]);
 assert.deepEqual(displayed(m,f,p,false,false),[]);
 assert.deepEqual(displayed(m,f,{...p,target:p.slot}),[]);
 assert.deepEqual(displayed(m,f,{...p,spillLanding:{x:6,z:0}}),[]);
 assert.deepEqual(displayed(m,{...f,stamina:15},p).map(x=>x?.name),["Leg drop","Mount",undefined,undefined]);
});
for(const seat of [0,1])for(const [i,move] of moves.entries())test("queued "+move+" lands in seat "+seat,()=>{
 const {m,f,p,tick,until}=fixture(seat);until(15);
 const offer=displayed(m,f,p)[i];
 assert.equal(offer?.enabled,true);
 tick({...offer.command,pressId:3});
 assert.equal(f.afterThrow.slot,1-seat);
 for(let n=0;n<125&&!m.events.some(e=>e.mat&&e.move===move&&e.outcome==="hit");n++)tick();
 assert.equal(f.inputReceipts.filter(r=>r.pressId===3&&r.move===move&&r.status==="started").length,1);
 assert.ok(m.events.some(e=>e.mat&&e.move===move&&e.outcome==="hit"&&e.attacker===seat));
});

for(const seat of [0,1])for(const [i,move] of moves.entries())test("early "+move+" dispatches once and lands in seat "+seat,()=>{
 const {m,f,p,tick,until}=fixture(seat);until(28);
 const dispatches=[];
 const send=(cmd={})=>{
   const resolved=releaseLocalLandingCall(m,f,p,cmd);
   if(resolved.act)dispatches.push([f.duration-f.age,resolved.pressId,resolved.act]);
   tick(resolved);
 };
 const offer=displayed(m,f,p)[i];
 assert.equal(offer?.enabled,true);
 send({...offer.command,pressId:3});
 assert.equal(f.afterThrow,undefined);
 assert.equal(pendingLandingCall(m,f)?.pressId,3);
 for(let n=0;n<130&&!m.events.some(e=>e.mat&&e.move===move&&e.outcome==="hit");n++)send();
 assert.deepEqual(dispatches,[[15,3,offer.command.act]],"record only the existing action at the real window");
 assert.equal(f.inputReceipts.filter(r=>r.pressId===3&&r.move===move&&r.status==="started").length,1);
 assert.ok(m.events.some(e=>e.mat&&e.move===move&&e.outcome==="hit"&&e.attacker===seat));
});

test("guard, neutral input, pause, a new throw instance, or a new action cannot release an old reservation",()=>{
 for(const reason of ["guard","neutral","pause","throw","action"]){
  const {m,f,p,tick,until}=fixture(1);until(27);
  const reserve={...displayed(m,f,p)[3].command,pressId:3};
  tick(releaseLocalLandingCall(m,f,p,reserve));
  assert.equal(pendingLandingCall(m,f)?.pressId,3);
  if(reason==="throw")f.actionInstance++;
  if(reason==="pause")clearLocalLandingCall(m);
  const cancel=reason==="guard"?{guard:true}:reason==="neutral"?{neutral:true}:
    reason==="action"?{act:"dodge",pressId:4}:{};
  tick(releaseLocalLandingCall(m,f,p,cancel));
  assert.equal(pendingLandingCall(m,f),null,reason);
  for(let n=0;n<100;n++){
   const resolved=releaseLocalLandingCall(m,f,p,{});
   assert.notEqual(resolved.pressId,3,reason);
   tick(resolved);
  }
  assert.ok(!f.inputReceipts.some(r=>r.pressId===3&&r.status==="started"),reason);
 }
});

test("reserving locally yields the same authoritative frames as recording the command at the window",()=>{
 const delayed=fixture(1),direct=fixture(1);
 delayed.until(28);direct.until(28);
 const cmd={...displayed(delayed.m,delayed.f,delayed.p)[3].command,pressId:7};
 for(let n=0;n<120;n++){
  const ready=delayed.f.mode==="throw"&&delayed.f.duration-delayed.f.age===15;
  const resolved=releaseLocalLandingCall(delayed.m,delayed.f,delayed.p,n===0?cmd:{});
  delayed.tick(resolved);
  direct.tick(ready?cmd:{});
  assert.deepEqual(delayed.m,direct.m,"the reservation cannot alter match state before or after dispatch");
 }
});

test("early local landing edges report queued, dispatched and canceled without fake authority receipts",()=>{
 for(const reason of ["dispatch","guard","neutral","pause","throw","action"]){
  const {m,f,p,tick,until}=fixture(1);until(27);
  const edge={...displayed(m,f,p)[3].command,pressId:3};
  const events=[];
  const note=(cmd,status,why)=>events.push({pressId:cmd.pressId,status,reason:why});
  const send=(cmd={})=>{const resolved=releaseLocalLandingCall(m,f,p,cmd,note);tick(resolved);return resolved;};
  assert.equal(send(edge).act,null);
  assert.deepEqual(events,[{pressId:3,status:"queued",reason:"throw-landing"}]);
  assert.ok(!f.inputReceipts.some(r=>r.pressId===3));
  if(reason==="dispatch"){
   while(f.duration-f.age>15)send();
   assert.equal(send().pressId,3);
   assert.equal(events.at(-1).status,"dispatched");
   assert.ok(f.inputReceipts.some(r=>r.pressId===3&&r.status==="queued"));
  }else{
   if(reason==="throw")f.actionInstance++;
   if(reason==="pause")clearLocalLandingCall(m);
   send(reason==="guard"?{guard:true}:reason==="neutral"?{neutral:true}:reason==="action"?{act:"dodge",pressId:4}:{});
   assert.equal(events.at(-1).status,"canceled");
   assert.ok(!f.inputReceipts.some(r=>r.pressId===3));
  }
  assert.equal(events.length,2);
  assert.equal(pendingLandingCall(m,f),null);
 }
});
