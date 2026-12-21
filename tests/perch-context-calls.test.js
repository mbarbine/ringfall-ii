// tests/perch-context-calls.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaContextCalls,arenaContextAdvice} from '../src/arena-context-calls.js';
import {createMatch,step} from '../src/simulation.js';
import {venues,moves} from '../src/league.js';
import {gripPolicy} from '../src/grip-policy.js';
import {attachCalls,callChoices} from '../src/call-pad.js';
import {guidance} from '../src/controls.js';
import {simpleCombatInput} from '../src/simple-combat-input.js';
import {canContextCover} from '../src/context-command.js';
import {heldPiece,updatePiece} from '../src/environment.js';
import {previewContextTarget} from '../src/context-target.js';
import {readyStamina} from '../src/context-readiness.js';
import {ownsPerchReach} from '../src/perch-reach.js';
import {tableOnFloor,cutsTable} from '../src/table.js';
import {callPanel} from './call-pad-fixture.js';
import {kineticPolicy} from '../src/kinetic-recovery.js';

const pullName='Pull off ropes';
const neutralGrab={act:'grapple',x:0,z:0,guard:false,run:false};
function fixture({venue='dome',seat=0,sx=1,sz=1,mode='singles',insetZ=.3,movementTuning,policy}={}){
 const m=createMatch({rules:39,mode,venue,ids:['chad','dale','mondo','sonny'],
  seed:1723,gripPolicy,directRoutes:'ring-v2',...(movementTuning?{movementTuning}:{}),
  ...(policy?{kineticPolicy:policy}:{})});
 const c=m.players[seat],f=m.players[1-seat],v=venues[venue];
 Object.assign(c,{x:sx*(v.x-.3),z:sz*(v.z-insetZ),angle:Math.atan2(-sx,-sz),
  stamina:40,vx:0,vz:0,speed:0});
 Object.assign(f,{x:c.x-sx*.8,z:c.z-sz*.8,angle:Math.atan2(sx,sz),
  stamina:40,vx:0,vz:0,speed:0});
 for(const q of m.players)if(q!==f&&q!==c)Object.assign(q,{x:-sx*3,z:-sz*2});
 const idle=Object.fromEntries(m.players.map(q=>[q.slot,{}]));
 const tick=(challenger={},climber={},others={})=>step(m,{...idle,...others,
  [f.slot]:challenger,[c.slot]:climber});
 tick({}, {act:'action',pressId:1});
 assert.equal(c.mode,'perched');
 return {m,f,c,v,tick,idle};
}
const pull=(m,f,c)=>arenaContextCalls(m,f,c)?.find(option=>option?.name===pullName);
const warned=(m,c,p)=>/reaching for you/i.test(arenaContextAdvice(m,c,p)?.cue??'');
const replace=(m,...actors)=>({...m,players:m.players.map(p=>actors.find(q=>q.slot===p.slot)??p)});

test('all corners, seats and ring venues expose one unchanged native pull and recovery',()=>{
 for(const venue of ['dome','turkey_dome'])for(const seat of [0,1])
  for(const sx of [-1,1])for(const sz of [-1,1]){
  const {m,f,c,v,tick,idle}=fixture({venue,seat,sx,sz}),before=JSON.stringify(m);
  const option=pull(m,f,c);
  assert.ok(option,'The native neutral Grab reach needs a visible contextual shortcut');
  assert.deepEqual(option.command,neutralGrab);
  const visible=callChoices(m,f,c,guidance(m,f,{},{}),false,null);
  assert.deepEqual(visible.find(choice=>choice?.name===pullName),option);
  assert.equal(JSON.stringify(m),before,'presentation must not change action ownership or intent');
  const sent=simpleCombatInput(m,f,c,option.command,v,()=>false,canContextCover);
  assert.deepEqual(sent,neutralGrab);
  const native=structuredClone(m),reserve=readyStamina(m,f),hp=c.hp;
  step(native,{...idle,[f.slot]:{...neutralGrab,pressId:2}});
  tick({...sent,pressId:2});
  assert.deepEqual(m,native,'the shortcut emits the existing command without hidden state changes');
  assert.equal(f.action,'grapple_miss');
  assert.equal(ownsPerchReach(f.perchReach,f,c),true);
  assert.equal(f.stamina,reserve-moves.grapple_miss.staminaCost);
  assert.equal(moves.grapple_miss.staminaCost,0,'ten stamina is admission reserve, not a new debit');
  assert.equal(f.inputReceipts.filter(r=>r.pressId===2&&r.status==='started'&&r.move==='grapple_miss').length,1);
  const started=m.tick;
  for(let i=0;i<18;i++){tick();step(native,idle);}
  const contacts=m.events.filter(e=>e.type==='perch-takedown');
  assert.equal(contacts.length,1);
  assert.equal(contacts[0].slot,f.slot);assert.equal(contacts[0].target,c.slot);
  assert.equal(contacts[0].t,started+18);
  assert.equal(contacts[0].contact.outcome,'takedown');
  assert.equal(c.mode,'down');assert.equal(c.hp,hp);assert.equal(c.falls,1);
  assert.equal(warned(m,c,f),false);
  for(let i=0;i<170&&c.mode!=='ready';i++){tick();step(native,idle);}
  assert.equal(c.mode,'ready');assert.equal(f.mode,'ready');
  assert.equal(m.events.filter(e=>e.type==='perch-takedown').length,1);
  assert.deepEqual(m,native);
 }
});

test('an owned committed reach warns the climber while retaining native exits',()=>{
 for(const seat of [0,1]){
  const {m,f,c,tick}=fixture({seat});
  tick({...neutralGrab,pressId:2});
  assert.equal(f.action,'grapple_miss');
  assert.ok(f.perchReach);
  const snapshot=JSON.stringify(m);
  const advice=arenaContextAdvice(m,c,f);
  assert.match(advice.cue,/reaching for you/i);
  assert.equal(advice.action,'Climb down');
  assert.equal(advice.urgent,true);
  assert.deepEqual(arenaContextCalls(m,c,f).map(option=>option?.name),
   ['Elbow','Dive kick','Crossbody','Splash']);
  assert.deepEqual(arenaContextCalls(m,c,f,true).map(option=>option?.name),
   ['Flip elbow','Flip kick','Flip splash']);
  assert.match(arenaContextAdvice(m,c,f,true).cue,/reaching for you/i);
  assert.equal(JSON.stringify(m),snapshot);
  c.stamina=0;
  assert.equal(arenaContextAdvice(m,c,f).cue,'Opponent reaching for you · Action to climb down');
  assert.ok(!arenaContextCalls(m,c,f).some(Boolean));
 }
});

test('the pull reserve includes the next ready tick without charging a fictional grab cost',()=>{
 for(const seat of [0,1])for(const stamina of [0,9.79,9.8,10]){
  const {m,f,c,tick}=fixture({seat});
  f.stamina=stamina;
  const offered=pull(m,f,c),eligible=stamina>=9.8;
  assert.equal(!!offered,eligible);
  const reserve=readyStamina(m,f);
  tick({...neutralGrab,pressId:2});
  assert.equal(ownsPerchReach(f.perchReach,f,c),eligible);
  assert.equal(f.stamina,reserve);
  if(eligible)assert.equal(f.action,'grapple_miss');
  else {
   assert.equal(f.mode,'ready');
   assert.ok(f.inputReceipts.some(r=>r.pressId===2&&r.status==='rejected'&&r.reason==='stamina'));
  }
 }
});

test('fresh kinetic cards require ten stamina before a pull while unmarked cards keep their old boundary',()=>{
 for(const venue of ['dome','turkey_dome'])for(const seat of [0,1])
  for(const policy of [undefined,kineticPolicy])for(const stamina of [9.8,9.99999,10]){
   const {m,f,c,tick}=fixture({venue,seat,policy});
   assert.equal(m.options.kineticPolicy,policy);
   f.stamina=stamina;
   const eligible=policy?stamina>=10:stamina>=9.8,option=pull(m,f,c);
   assert.equal(!!option,eligible);
   assert.equal(arenaContextAdvice(m,f,c)?.grab,eligible?pullName:undefined);
   const expected=policy?stamina:stamina+.2;
   assert.equal(readyStamina(m,f),expected);
   tick({...neutralGrab,pressId:2});
   assert.equal(ownsPerchReach(f.perchReach,f,c),eligible);
   assert.equal(f.stamina,expected);
   if(eligible)assert.equal(f.action,'grapple_miss');
   else {
    assert.equal(f.mode,'ready');
    assert.ok(f.inputReceipts.some(r=>r.pressId===2&&r.status==='rejected'&&r.reason==='stamina'));
    tick();
    assert.ok(f.stamina>=10,'only a subsequent recovery tick funds the new pull');
    const recovered=pull(m,f,c);assert.ok(recovered);
    const reserve=f.stamina;
    tick({...recovered.command,pressId:3});
    assert.equal(ownsPerchReach(f.perchReach,f,c),true);
    assert.equal(f.stamina,reserve);
   }
  }
});

test('explicit neutral pull stays available while primary Grab respects Guard, run and steering',()=>{
 for(const seat of [0,1]){
  const {m,f,c,tick,idle}=fixture({seat});
  f.stamina=9.8;f.guard=true;
  assert.equal(arenaContextAdvice(m,f,c,false,{}).grab,pullName);
  for(const aim of [{guard:true},{run:true},{x:.001},{z:-.001},{x:1,z:1,run:true}])
   assert.equal(arenaContextAdvice(m,f,c,false,aim).grab,undefined);
  assert.equal(arenaContextAdvice(m,f,c,true,{}).grab,undefined);
  const choice=arenaContextCalls(m,f,c,true).find(option=>option?.name===pullName);
  assert.deepEqual(choice.command,neutralGrab);
  const guarded=structuredClone(m);
  step(guarded,{...idle,[f.slot]:{...neutralGrab,guard:true,pressId:2}});
  assert.equal(guarded.players[f.slot].mode,'ready');
  assert.equal(ownsPerchReach(guarded.players[f.slot].perchReach,guarded.players[f.slot],guarded.players[c.slot]),false);
  tick({...choice.command,pressId:2});
  assert.equal(ownsPerchReach(f.perchReach,f,c),true);
  assert.equal(f.stamina,10);assert.equal(f.guard,false);
 }
});

test('the inclusive native range and conservative neutral travel bound agree at admission',()=>{
 for(const seat of [0,1])for(const gap of [1.4-1e-8,1.4,1.4+1e-8]){
  const {m,f,c,tick}=fixture({seat,insetZ:.25});
  f.x=c.x;f.z=c.z-gap;
  const actual=Math.hypot(f.x-c.x,f.z-c.z),eligible=actual<=1.4;
  if(gap===1.4)assert.equal(actual,1.4);
  assert.equal(!!pull(m,f,c),eligible);
  tick({...neutralGrab,pressId:2});
  assert.equal(ownsPerchReach(f.perchReach,f,c),eligible);
 }
 for(const seat of [0,1])for(const movementTuning of [undefined,{version:1},{version:2}])
  for(const [gap,vz,offered,nativeReach] of [[1.399,-3,false,false],[1.2,-3,true,true],[1.399,3,false,true]]){
   const {m,f,c,tick}=fixture({seat,insetZ:.25,movementTuning});
   f.x=c.x;f.z=c.z-gap;f.vz=vz;
   assert.equal(!!pull(m,f,c),offered);
   tick({...neutralGrab,pressId:2});
   assert.equal(ownsPerchReach(f.perchReach,f,c),nativeReach);
  }
});

test('native neutral target selection controls the offer and never changes live target memory',()=>{
 for(const seat of [0,1]){
  const {m,f,c,tick}=fixture({seat,mode:'royale'}),near=m.players[2];
  Object.assign(near,{x:f.x-.6,z:f.z,mode:'ready',outside:false});
  f.intentTarget=c.slot;
  const snapshot=JSON.stringify(m);
  assert.equal(previewContextTarget(m,f,neutralGrab),near);
  assert.equal(pull(m,f,c),undefined);
  assert.equal(arenaContextAdvice(m,f,c)?.grab,undefined);
  assert.equal(JSON.stringify(m),snapshot);
  tick({...neutralGrab,pressId:2});
  assert.equal(f.mode,'grip');assert.equal(f.target,near.slot);
  assert.equal(near.mode,'held');assert.equal(c.mode,'perched');
  assert.equal(f.perchReach,undefined);
 }
});

test('a climber sees an incoming owned reach even when another rival is selected in crowded modes',()=>{
 for(const mode of ['royale','tag'])for(const seat of [0,1]){
  const {m,f,c,tick}=fixture({seat,mode});
  tick({...neutralGrab,pressId:2});
  assert.equal(ownsPerchReach(f.perchReach,f,c),true);
  const other=m.players.find(q=>q!==f&&q!==c&&(mode!=='tag'||q.slot%2!==c.slot%2));
  Object.assign(other,{x:c.x-.2,z:c.z,mode:'ready',outside:false});
  c.intentTarget=other.slot;
  assert.equal(previewContextTarget(m,c),other);
  const before=JSON.stringify(m),advice=arenaContextAdvice(m,c,other);
  assert.match(advice.cue,/reaching for you/i);
  assert.equal(advice.action,'Climb down');assert.equal(advice.urgent,true);
  assert.equal(JSON.stringify(m),before);
 }
});

test('a dismount, dive, natural expiry and fresh climb cannot inherit an old reach warning',()=>{
 for(const seat of [0,1])for(const answer of ['action','jump','reclimb','expiry']){
  const {m,f,c,tick}=fixture({seat});
  if(answer==='expiry')c.age=c.duration-2;
  const option=pull(m,f,c);assert.ok(option);
  tick({...option.command,pressId:2});
  assert.equal(ownsPerchReach(f.perchReach,f,c),true);
  const record={...f.perchReach};
  if(answer==='expiry'){
   assert.equal(warned(m,c,f),false,'the next tick is already the native dismount');
   assert.equal(arenaContextAdvice(m,c,f).action,'Wait');
   tick();
  }else{
   for(let i=0;i<8;i++)tick();
   assert.equal(warned(m,c,f),true);
   tick({}, {act:answer==='reclimb'?'action':answer,pressId:3});
   assert.equal(warned(m,c,f),false);
   if(answer==='reclimb'){
    tick({}, {act:'action',pressId:4});
    assert.equal(c.mode,'perched');assert.notEqual(c.actionInstance,record.perchInstance);
    assert.equal(warned(m,c,f),false);
    assert.equal(arenaContextAdvice(m,c,f).action,'Climb down');
   }
  }
  for(let i=0;i<30;i++)tick();
  assert.equal(m.events.filter(e=>e.type==='perch-takedown').length,0);
  assert.equal(c.falls,0);
  assert.equal(warned(m,c,f),false);
 }
});

test('a real third-party strike interrupts the committed reach and clears the warning',()=>{
 for(const seat of [0,1]){
  const {m,f,c,tick}=fixture({seat,mode:'royale'});
  tick({...neutralGrab,pressId:2});
  assert.equal(warned(m,c,f),true);
  const other=m.players[2];
  Object.assign(other,{x:f.x-.7,z:f.z,angle:Math.PI/2,stamina:40});
  tick({}, {},{[other.slot]:{act:'punch',pressId:3}});
  assert.equal(other.target,f.slot);
  for(let i=0;i<16&&f.action==='grapple_miss';i++)tick();
  assert.ok(m.events.some(e=>e.attacker===other.slot&&e.defender===f.slot&&e.outcome==='hit'));
  assert.notEqual(f.action,'grapple_miss');assert.equal(f.perchReach,undefined);
  assert.equal(c.mode,'perched');assert.equal(warned(m,c,other),false);
  for(let i=0;i<25;i++)tick();
  assert.equal(m.events.filter(e=>e.type==='perch-takedown').length,0);
 }
});

test('unowned, interrupted, expired and malformed reach records cannot paint a threat',()=>{
 for(const seat of [0,1]){
  const {m,f,c,tick}=fixture({seat});
  tick({...neutralGrab,pressId:2});
  for(const patch of [{mode:'ready'},{mode:'stun'},{action:'jab'},{target:f.slot},
   {actionInstance:f.actionInstance+1},{age:-1},{age:NaN},{age:18},{age:19},{hit:true},
   {eliminated:true},{outside:true},{x:NaN},{x:c.x-1.401,z:c.z},{perchReach:null},
   {perchReach:{...f.perchReach,slot:f.slot}},
   {perchReach:{...f.perchReach,perchInstance:c.actionInstance+1}},
   {perchReach:{...f.perchReach,reachInstance:undefined}}]){
    const rival={...f,...patch},snapshot=replace(m,rival),before=JSON.stringify(snapshot);
    assert.equal(warned(snapshot,c,rival),false);
    assert.equal(JSON.stringify(snapshot),before);
   }
  for(const patch of [{mode:'ready'},{actionInstance:c.actionInstance+1},
   {outside:true},{age:c.duration-1},{eliminated:true}]){
    const climber={...c,...patch};
    assert.equal(warned(replace(m,climber),climber,f),false);
   }
  const last={...f,age:17};
  assert.equal(warned(replace(m,last),c,last),true);
 }
});

test('held and loose objects keep their bank priority while corner and dive choices stay intact',()=>{
 for(const seat of [0,1])for(const kind of ['chair','bin']){
  const {m,f,c}=fixture({seat});
  updatePiece(m,kind,{owner:f.slot,x:f.x,z:f.z,outside:false});
  assert.equal(pull(m,f,c),undefined);
  const gear=heldPiece(m,f.slot);
  assert.ok(callChoices(m,f,c,guidance(m,f,{},{}),false,gear)[0].name.endsWith(' sweep'));
  assert.equal(arenaContextAdvice(m,f,c)?.grab,undefined);
  updatePiece(m,kind,{owner:null,x:f.x-.9,z:f.z,outside:false});
  assert.ok(pull(m,f,c),'the arena candidate remains native when hands are free');
  const visible=callChoices(m,f,c,guidance(m,f,{},{}),false,null);
  assert.deepEqual(visible.map(option=>option.name),['Pick up '+kind]);
 }
 for(const seat of [0,1]){
  const {m,f,c}=fixture({seat});
  f.x=c.x-.15;f.z=c.z-.15;
  assert.deepEqual(arenaContextCalls(m,f,c).map(option=>option.name),
   ['Climb corner','Exit ring',pullName]);
  assert.match(arenaContextAdvice(m,f,c).cue,/Climb for aerial attacks/);
  assert.deepEqual(arenaContextCalls(m,c,f).map(option=>option?.name),
   ['Elbow','Dive kick','Crossbody','Splash']);
 }
});

test('ring floor, next-tick expiry, ownership and live-state checks bound the pull offer',()=>{
 const {m,f,c}=fixture();
 for(const patch of [{mode:'stun'},{mode:'down'},{mode:'attack'},{wire:{}},{surge:{}},
  {commit:{}},{inside:{}},{haul:{}},{rack:{}},{matPlay:{}},{groundPress:{}},{afterThrow:{}},
  {launch:{}},{runTicks:19},{coast:1},{rebound:1},{outside:true},{flight:{}},
  {eliminated:true},{x:NaN},{stamina:NaN},{actionInstance:undefined},
  {guardContact:{t:m.tick,redirect:1,start:{x:0,z:0},goal:{x:.24,z:0}}}]){
   const actor={...f,...patch};
   assert.equal(pull(replace(m,actor),actor,c),undefined);
  }
 for(const patch of [{mode:'ready'},{mode:'down'},{outside:true},{eliminated:true},
  {actionInstance:undefined},{age:NaN},{age:-1},{age:c.duration-1},{duration:NaN},{x:NaN}]){
   const climber={...c,...patch};
   assert.equal(pull(replace(m,climber),f,climber),undefined);
  }
 for(const patch of [{version:38},{phase:'done'},{result:{}},{pin:{}},{lock:{}},
  {standCount:{}},{intermission:{}}])assert.equal(pull({...m,...patch},f,c),undefined);
 for(const venue of ['yard','backstage','underground'])
  assert.equal(pull({...m,options:{...m.options,venue}},f,c),undefined);
 for(const seat of [0,1]){
  const row=fixture({seat});row.c.age=row.c.duration-1;
  assert.equal(pull(row.m,row.f,row.c),undefined);
  row.tick({...neutralGrab,pressId:2});
  assert.equal(ownsPerchReach(row.f.perchReach,row.f,row.c),false);
 }
});

test('table clearance follows the native surface instead of blocking a different floor',()=>{
 for(const seat of [0,1])for(const outside of [false,true]){
  const {m,f,c,tick}=fixture({seat});
  f.outside=c.outside=outside;
  Object.assign(m.table,{x:(f.x+c.x)/2,z:(f.z+c.z)/2,broken:false});
  assert.equal(cutsTable(m.table,f,c),true);
  assert.equal(tableOnFloor(m,f),outside);
  assert.equal(!!pull(m,f,c),!outside);
  tick({...neutralGrab,pressId:2});
  assert.equal(ownsPerchReach(f.perchReach,f,c),!outside);
 }
});

test('a painted pull is revalidated after separation, fatigue, dismount, pickup or target changes',()=>{
 for(const seat of [0,1])for(const change of ['range','stamina','dismount','prop','target']){
  const {m,f,c}=fixture({seat,mode:change==='target'?'royale':'singles'});
  const panel=callPanel(true),input={aim:{x:0,z:0,guard:false},keys:{}},paint=attachCalls(panel,input);
  assert.equal(paint(m,f,c,guidance(m,f,{},input.aim),null,false,false),true);
  const index=panel.buttons.findIndex(button=>button.textContent===pullName);
  assert.ok(index>=0);const key='call'+(index+1);
  assert.deepEqual(input.resolveCall(key),neutralGrab);
  if(change==='range')f.x-=3;
  else if(change==='stamina')f.stamina=9.79;
  else if(change==='dismount')c.mode='ready';
  else if(change==='prop')updatePiece(m,'chair',{owner:f.slot,x:f.x,z:f.z,outside:false});
  else Object.assign(m.players[2],{x:f.x-.6,z:f.z,mode:'ready',outside:false});
  assert.equal(input.resolveCall(key),undefined,change+' must not reuse the painted pull command');
 }
});
