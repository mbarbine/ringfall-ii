// tests/context-call-revalidation.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch,step,nearest} from '../src/simulation.js';
import {attachCalls,callChoices} from '../src/call-pad.js';
import {guidance} from '../src/controls.js';
import {heldPiece,updatePiece} from '../src/environment.js';
import {envSwingMove} from '../src/environment-moves.js';
import {balance,moves} from '../src/league.js';
import {actions} from '../src/mat-exchange.js';
import {callPanel} from './call-pad-fixture.js';
import {previewContextTarget} from '../src/context-target.js';
import {gripPolicy} from '../src/grip-policy.js';
import {contextualChoice} from '../src/context-command.js';
import {gripActionGuide} from '../src/grip-action-guide.js';

function fixture(seat=0,venue='dome'){
 const m=createMatch({rules:39,mode:'singles',ids:['chad','dale'],venue,closeStart:true,seed:418001});
 const f=m.players[seat],p=m.players[1-seat];
 Object.assign(f,{mode:'ready',x:0,z:0,angle:0,stamina:100,speed:0,vx:0,vz:0});
 Object.assign(p,{mode:'ready',x:0,z:3,angle:Math.PI,stamina:100,speed:0,vx:0,vz:0});
 const tick=(command={},defense={})=>step(m,{[seat]:command,[1-seat]:defense});
 const run=n=>{for(let i=0;i<n;i++)tick();};
 return {m,f,p,tick,run};
}
function panel(m,f,p){
 const root=callPanel(true),input={aim:{x:0,z:0,guard:false},keys:{}},render=attachCalls(root,input);
 const paint=(watching=false)=>render(m,f,p,guidance(m,f,input.keys,input.aim),heldPiece(m,f.slot),watching,false);
 const key=predicate=>{
  const options=callChoices(m,f,p,guidance(m,f,input.keys,input.aim),input.aim.guard,heldPiece(m,f.slot));
  const at=options.findIndex(option=>option&&predicate(option));
  assert.ok(at>=0,'expected contextual option: '+options.map(option=>option?.name).join(', '));
  assert.equal(root.buttons[at].textContent,options[at].name,'the command must belong to the painted label');
  return 'call'+(at+1);
 };
 return {root,input,paint,key};
}
function objects(seat=0){
 const x=fixture(seat,'yard');
 x.m.objects=x.m.objects.filter(o=>['chair','bin'].includes(o.kind));
 updatePiece(x.m,'chair',{x:.65,z:0,outside:false,owner:null});
 updatePiece(x.m,'bin',{x:-3,z:0,outside:false,owner:null});
 return x;
}

test('a painted drop never becomes a same-button mounted punch before the next paint',()=>{
 const {m,f,p,tick,run}=fixture();
 Object.assign(f,{z:-1.35});Object.assign(p,{mode:'down',age:30,duration:150,landed:true,z:.55,angle:0});
 const ui=panel(m,f,p);assert.equal(ui.paint(),true);
 const drop=ui.key(option=>option.name==='Elbow drop');
 assert.equal(ui.input.resolveCall(drop)?.act,'punch');
 tick({act:'jump',pressId:1});run(26);
 assert.equal(f.mode,'mat');assert.equal(f.action,'mount');
 assert.equal(ui.input.resolveCall(drop),undefined,'old Punch command cannot silently become Head shot');
 assert.equal(ui.paint(),true);
 assert.equal(ui.input.resolveCall(ui.key(option=>option.name==='Head shot'))?.act,'punch');
});

test('a stale offer cannot survive a complete action and re-entry to the same stance',()=>{
 const {m,f,p,tick,run}=fixture(),ui=panel(m,f,p);assert.equal(ui.paint(),true);
 const key=ui.key(option=>option.name==='Uppercut'),instance=f.actionInstance;
 tick({act:'punch',pressId:1});run(65);
 assert.equal(f.mode,'ready');assert.equal(p.mode,'ready');
 assert.notEqual(f.actionInstance,instance);
 assert.equal(ui.input.resolveCall(key),undefined,'same stance and label belong to a new action epoch');
 assert.equal(ui.paint(),true);assert.ok(ui.input.resolveCall(ui.key(option=>option.name==='Uppercut')));
});

for(const seat of [0,1])test('expired grounded defense is refused between paint and press on seat '+seat,()=>{
 const {m,f,p,tick}=fixture(seat);
 Object.assign(f,{z:-1.35});Object.assign(p,{mode:'down',age:30,duration:150,landed:true,z:.55,angle:0});
 tick({act:'punch'});
 while(f.age<actions.elbow_drop.contact-7)tick();
 const ui=panel(m,p,f);assert.equal(ui.paint(),true);
 const roll=ui.key(option=>option.name==='Roll away');assert.equal(ui.input.resolveCall(roll)?.act,'kick');
 tick();
 assert.equal(ui.input.resolveCall(roll),undefined,'next-tick clearance window expired without another HUD paint');
});

test('result, nonlive phase, and spectator repaint invalidate previously painted controls',()=>{
 for(const stop of ['result','phase','watching']){
  const {m,f,p}=fixture(),ui=panel(m,f,p);assert.equal(ui.paint(),true);
  const key=ui.key(option=>option.command.act==='punch');assert.ok(ui.input.resolveCall(key));
  if(stop==='result')m.result={winner:1};
  else if(stop==='phase')m.phase='ended';
  else ui.paint(true);
  assert.equal(ui.input.resolveCall(key),undefined,stop);
 }
});

test('a claimed pickup never silently rebinds the same prop command to a different nearby object',()=>{
 const {m,f,p,tick,run}=objects(),ui=panel(m,f,p);assert.equal(ui.paint(),true);
 const pickup=ui.key(option=>option.command.act==='prop'&&!option.command.guard);
 assert.ok(ui.input.resolveCall(pickup));
 updatePiece(m,'chair',{owner:p.slot});updatePiece(m,'bin',{x:.65,z:0});
 assert.equal(ui.input.resolveCall(pickup),undefined,'another object cannot inherit the stale pickup');
 assert.equal(ui.paint(),true);
 const replacement=ui.input.resolveCall(ui.key(option=>option.command.act==='prop'&&!option.command.guard));
 assert.ok(replacement);tick({...replacement,pressId:1});run(15);
 assert.equal(heldPiece(m,f.slot)?.kind,'bin');
 assert.equal(heldPiece(m,p.slot)?.kind,'chair');
});

for(const seat of [0,1])test('a painted pickup cannot become a carry after native target selection changes on seat '+seat,()=>{
 const m=createMatch({rules:39,mode:'royale',venue:'yard',ids:['chad','dale','mondo','sonny'],seed:921,closeStart:true});
 const f=m.players[seat],p=m.players[1-seat],down=m.players[2],fourth=m.players[3];
 Object.assign(f,{x:0,z:0,angle:0,stamina:100,outside:false,intentTarget:p.slot});
 Object.assign(p,{x:0,z:4,angle:Math.PI,outside:false});
 Object.assign(down,{x:0,z:-4,angle:Math.PI,mode:'down',landed:true,age:30,duration:500,outside:false});
 Object.assign(fourth,{x:-4,z:-4,angle:0,outside:false});
 m.table.broken=true;
 updatePiece(m,'chair',{x:.65,z:0,outside:false,owner:null});
 const ui=panel(m,f,p);assert.equal(ui.paint(),true);
 const key=ui.key(option=>option.id==='pickup:chair');assert.ok(ui.input.resolveCall(key));

 // The cached visual target survives until the next native command selection.
 down.z=1.2;
 assert.equal(nearest(m,f),p);
 const before=JSON.stringify(m),command={act:'prop',x:0,z:0,guard:false,run:false};
 assert.equal(previewContextTarget(m,f,command),down);
 assert.equal(JSON.stringify(m),before,'A context preview must not write live intent state');
 const native=structuredClone(m);
 step(native,{0:{},1:{},2:{},3:{},[seat]:{...command,pressId:1}});
 assert.equal(native.players[seat].mode,'carrier');
 assert.equal(native.players[seat].target,down.slot);
 assert.equal(native.objects.find(o=>o.kind==='chair').pickup??null,null);

 assert.equal(ui.input.resolveCall(key),undefined,'An old pickup must not silently shoulder the newly selected rival');
 assert.equal(JSON.stringify(m),before,'Revalidation must not advance or retarget the match');
 const fresh=callChoices(m,f,p,guidance(m,f,ui.input.keys,ui.input.aim),false,heldPiece(m,seat));
 assert.equal(fresh.some(option=>option?.id==='pickup:chair'),false,'Repaint must stop promising a pickup too');
});

test('context target preview preserves native directional selection and the classic target contract',()=>{
 const m=createMatch({rules:39,mode:'royale',venue:'yard',ids:['chad','dale','mondo','sonny'],seed:921,closeStart:true});
 const [f,p,side,fourth]=m.players;
 Object.assign(f,{x:0,z:0,angle:0,outside:false,intentTarget:1});
 Object.assign(p,{x:0,z:2,outside:false});
 Object.assign(side,{x:2,z:0,outside:false});
 Object.assign(fourth,{x:-4,z:-4,outside:false});
 const before=JSON.stringify(m),command={act:'punch',x:1,z:0};
 assert.equal(previewContextTarget(m,f,command),side);
 assert.equal(JSON.stringify(m),before);
 const native=structuredClone(m);
 step(native,{0:command,1:{},2:{},3:{}});
 assert.equal(native.players[0].intentTarget,side.slot);
 m.options.intentPolicy='classic';
 assert.equal(previewContextTarget(m,f,command),nearest(m,f));
 assert.notEqual(previewContextTarget(m,f,command),f);
});

for(const seat of [0,1])test('residual movement cannot turn an advertised pickup into a shoulder carry on seat '+seat,()=>{
 const {m,f,p}=objects(seat);
 Object.assign(p,{x:0,z:1.56,angle:0,mode:'down',landed:true,age:30,duration:500,outside:false});
 m.table.broken=true;
 const ui=panel(m,f,p);assert.equal(ui.paint(),true);
 const key=ui.key(option=>option.id==='pickup:chair');assert.ok(ui.input.resolveCall(key));
 Object.assign(f,{vz:2,speed:2});
 const native=structuredClone(m);
 step(native,{[seat]:{act:'prop',pressId:1},[1-seat]:{}});
 assert.equal(native.players[seat].mode,'carrier','Ready movement closes the lift radius before prop admission');
 assert.equal(native.players[seat].target,p.slot);
 const before=JSON.stringify(m);
 assert.equal(ui.input.resolveCall(key),undefined,'A pickup cannot promise an object inside the moving lift ambiguity band');
 assert.equal(JSON.stringify(m),before);
});

test('finishing an advertised pickup cannot turn the original tap into a drop',()=>{
 const {m,f,p,tick,run}=objects(),ui=panel(m,f,p);assert.equal(ui.paint(),true);
 const key=ui.key(option=>option.command.act==='prop'&&!option.command.guard);
 tick({...ui.input.resolveCall(key),pressId:1});run(15);
 assert.equal(heldPiece(m,f.slot)?.kind,'chair');
 assert.equal(f.mode,'ready');
 assert.equal(ui.input.resolveCall(key),undefined,'same native prop command now means dropping the owned object');
});

test('lost or broken held objects cannot turn an advertised prop strike into an unarmed attack',()=>{
 for(const change of ['owner','broken']){
  const {m,f,p}=objects();updatePiece(m,'chair',{owner:f.slot});
  const ui=panel(m,f,p);assert.equal(ui.paint(),true);
  const swing=ui.key(option=>option.command.act==='punch'&&!option.command.guard);
  assert.ok(ui.input.resolveCall(swing));
  updatePiece(m,'chair',change==='owner'?{owner:p.slot}:{brokenAt:m.tick});
  assert.equal(ui.input.resolveCall(swing),undefined,change+' changes native Punch meaning');
 }
});

test('stamina and Guard are rechecked while no-cost prop placement remains available',()=>{
 const {m,f,p,tick}=objects();updatePiece(m,'chair',{owner:f.slot});
 const ui=panel(m,f,p);assert.equal(ui.paint(),true);
 const swing=ui.key(option=>option.command.act==='punch'&&!option.command.guard);
 const drop=ui.key(option=>option.command.act==='prop'&&!option.command.guard);
 f.stamina=0;
 assert.equal(ui.input.resolveCall(swing),undefined,'the advertised strike became unaffordable');
 assert.equal(ui.input.resolveCall(drop)?.act,'prop','releasing the object remains free');
 ui.input.aim.guard=true;
 assert.equal(ui.input.resolveCall(drop),undefined,'Guard now advertises placement instead of dropping');
 assert.equal(ui.paint(),true);
 const place=ui.input.resolveCall(ui.key(option=>option.command.act==='prop'&&option.command.guard));
 assert.equal(place?.guard,true);tick({...place,pressId:1});
 assert.equal(heldPiece(m,f.slot),undefined);
 assert.equal(m.objects.find(object=>object.kind==='chair').braced,true);
 assert.ok(m.events.some(event=>event.type==='gear-set'));
});

test('guarded prop shortcuts include next-tick Guard drain before advertising the named strike',()=>{
 for(const seat of [0,1])for(const kind of ['chair','bin']){
  const {m,f,p,tick}=objects(seat);updatePiece(m,kind,{owner:f.slot});
  const id=envSwingMove(kind,true),cost=moves[id].staminaCost,drain=balance.block.holdDrainPerSecond/60;
  f.stamina=cost+drain;
  const ui=panel(m,f,p);assert.equal(ui.paint(),true);
  const close=ui.key(option=>option.command.act==='punch'&&option.command.guard);
  assert.ok(ui.input.resolveCall(close));
  f.stamina=cost;
  assert.equal(ui.input.resolveCall(close),undefined,kind+' must not fall back to the generic prop attack');
  f.stamina=cost+drain;
  const command=ui.input.resolveCall(close);assert.ok(command);
  tick({...command,pressId:1});
  assert.equal(f.action,id,kind+' starts the advertised environmental strike');
 }
});

for(const seat of [0,1])test('revalidation preserves an already-paid zero-reserve grip Slam on seat '+seat,()=>{
 const {m,f,p,tick,run}=fixture(seat);
 Object.assign(f,{x:-.55,z:0,angle:Math.PI/2});Object.assign(p,{x:.55,z:0,angle:-Math.PI/2});
 m.options.gripPolicy='entry-only-v2';
 tick({act:'grapple',pressId:1});run(16);assert.equal(f.mode,'grip');
 f.stamina=0;
 const before=JSON.stringify(m);
 assert.equal(previewContextTarget(m,f,{act:'slam',x:-1,z:-1}),p);
 assert.equal(JSON.stringify(m),before,'An owned zero-reserve grip stays authoritative during target preview');
 const ui=panel(m,f,p);assert.equal(ui.paint(),true);
 const key=ui.key(option=>option.command.act==='slam');
 const advertised=ui.root.buttons[Number(key.at(-1))-1].textContent;
 tick();
 const command=ui.input.resolveCall(key);assert.equal(command?.act,'slam',advertised);
 tick({...command,pressId:2});run(150);
 assert.ok(m.events.some(event=>event.type==='throw'&&event.slot===seat&&event.target===1-seat&&event.outcome==='hit'));
 assert.ok(p.hp<100);assert.equal(f.stamina>=0,true);
});

for(const seat of [0,1])test('painted current-policy rear calls survive a rotating switch on seat '+seat,()=>{
 for(const [id,act] of [['german_suplex','smack'],['full_nelson_slam','kung'],['olympic_slam','slam']]){
  for(const paintAge of [1,8,16]){
   const m=createMatch({rules:39,mode:'singles',ids:['chad','dale'],venue:'dome',seed:17,
    spacing:'footwork-v3',directRoutes:'ring-v2',gripPolicy});
   const f=m.players[seat],p=m.players[1-seat];
   Object.assign(f,{x:-.5,z:0,angle:Math.PI/2,stamina:100});
   Object.assign(p,{x:.5,z:0,angle:-Math.PI/2,stamina:100});
   const tick=(command={})=>step(m,{[seat]:command,[1-seat]:{}});
   assert.equal(m.options.gripPolicy,gripPolicy);
   tick({act:'grapple',pressId:1});
   while(m.tick<24)tick();
   assert.equal(f.mode,'grip');assert.equal(p.mode,'held');
   f.stamina=0;
   tick({act:'dodge',pressId:2});
   for(let i=0;i<19&&f.age<paintAge;i++)tick();
   assert.equal(f.mode,'grip');assert.equal(f.rear,true);assert.equal(f.age,paintAge);

   const ui=panel(m,f,p);assert.equal(ui.paint(),true);
   const name=moves[id].displayName,key=ui.key(option=>option.name===name);
   const expected={act,x:0,z:0,guard:false,run:false};
   assert.deepEqual(ui.input.resolveCall(key),expected);
   const angle=f.angle,instance=f.actionInstance;
   // No repaint occurs while the authored switch rotates the live pair.
   tick();tick();
   assert.equal(f.mode,'grip');assert.equal(f.age,paintAge+2);
   assert.equal(f.actionInstance,instance);assert.notEqual(f.angle,angle);
   const before=JSON.stringify(m),command=ui.input.resolveCall(key);
   assert.deepEqual(command,expected,name+' keeps its named native release');
   assert.equal(JSON.stringify(m),before,'Revalidation cannot advance or retarget the match');
   assert.equal(ui.root.buttons[Number(key.at(-1))-1].textContent,name);

   tick({...command,pressId:3});
   for(let i=0;i<20&&f.mode==='grip';i++)tick();
   assert.equal(f.mode,'throw');assert.equal(f.action,id);assert.equal(p.mode,'thrown');
   assert.equal(f.stamina,0,'the paid tie admits its named release at zero reserve');
   assert.deepEqual(f.inputReceipts.filter(r=>r.pressId===3&&r.status!=='queued')
    .map(r=>[r.status,r.move]),[['started',id]]);
   assert.equal(ui.input.resolveCall(key),undefined,'A completed switch cannot leave the old grip button armed');
   for(let i=0;i<250&&(f.mode!=='ready'||p.mode!=='ready');i++)tick();
   const hits=m.events.filter(e=>e.type==='throw'&&e.slot===seat);
   assert.equal(hits.length,1);assert.equal(hits[0].move,id);assert.equal(hits[0].outcome,'hit');
   assert.ok(p.hp<100);assert.equal(p.falls,1);
   assert.equal(f.mode,'ready');assert.equal(p.mode,'ready');
  }
 }
});

for(const seat of [0,1])test('rear hold follows guard, ownership, format and entry payment on seat '+seat,()=>{
 const {m,f,p,tick,run}=fixture(seat);
 m.options.gripPolicy=gripPolicy;
 p.z=1;
 tick({act:'grapple'});run(24);
 tick({act:'dodge'});run(27);
 assert.ok(f.rear && f.mode==='grip' && p.mode==='held');
 f.stamina=0;
 const ui=panel(m,f,p);
 const action={act:'action',guard:true};
 const check=legal=>{
  const tip=guidance(m,f,{},action,p);
  const label=legal?'Hold':'Release Guard';
  assert.equal(tip.action,label);
  assert.equal(contextualChoice(m,f,p,action).word,label);
  assert.equal(callChoices(m,f,p,tip,true).some(c=>c?.name==='Riverbend clutch'),legal);
  assert.equal(gripActionGuide(m,f,{ring:true},{}).includes('Guard + Action'),legal);
 };
 assert.ok(ui.paint());
 const lift=ui.key(c=>c.name==='Lift');
 ui.input.aim.guard=true;
 assert.equal(ui.input.resolveCall(lift),undefined);
 assert.ok(ui.paint());
 const hold=ui.key(c=>c.name==='Riverbend clutch');
 check(true);
 ui.input.aim.guard=false;
 assert.equal(ui.input.resolveCall(hold),undefined);
 ui.input.aim.guard=true;
 for(const [target,key,value] of [[m.options,'format','brawl'],[m.options,'gripPolicy',undefined],
     [p,'target',-1],[p,'eliminated',true],[f,'outside',true]]){
  const old=target[key];
  target[key]=value;
  if(key==='outside')p.outside=true;
  check(false);
  assert.equal(ui.input.resolveCall(hold),undefined,key);
  target[key]=old;
  if(key==='outside')p.outside=old;
 }
 const cmd=ui.input.resolveCall(hold);
 assert.equal(cmd?.act,'action');
 assert.equal(cmd.guard,true);
 tick(cmd);
 assert.equal(m.lock?.owner,seat);
 assert.equal(m.lock?.defender,1-seat);
 assert.equal(m.events.filter(e=>e.type==='pressure').length,1);
 assert.equal(ui.input.resolveCall(hold),undefined);
});
