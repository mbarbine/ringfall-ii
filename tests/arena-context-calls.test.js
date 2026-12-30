// tests/arena-context-calls.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaContextCalls,arenaContextAdvice,arenaGripCalls} from '../src/arena-context-calls.js';
import {createMatch,step} from '../src/simulation.js';
import {venues,moves} from '../src/league.js';
import {simpleCombatInput} from '../src/simple-combat-input.js';
import {contextualChoice,contextualCommand,canContextCover} from '../src/context-command.js';
import {callChoices} from '../src/call-pad.js';
import {guidance} from '../src/controls.js';
import {heldPiece,updatePiece} from '../src/environment.js';
import {previewContextTarget} from '../src/context-target.js';
import {gripPolicy} from '../src/grip-policy.js';

function fixture(venue='dome',seat=0){
 const m=createMatch({ids:['chad','dale'],rules:39,venue,mode:'singles',seed:41123});
 const f=m.players[seat],p=m.players[1-seat],v=venues[venue];
 Object.assign(f,{mode:'ready',x:0,z:0,stamina:100,hype:0,vx:0,vz:0,speed:0});
 Object.assign(p,{mode:'ready',x:0,z:1.8,stamina:100,hype:0,vx:0,vz:0,speed:0});
 const tick=(command={},defense={})=>step(m,{[seat]:command,[1-seat]:defense});
 return {m,f,p,v,tick};
}
const option=(m,f,p,name)=>arenaContextCalls(m,f,p)?.find(c=>c?.name===name);
function climb(row,sx=1,sz=1){
 const {m,f,p,v,tick}=row;
 Object.assign(f,{x:sx*(v.x-.35),z:sz*(v.z-.35)});
 Object.assign(p,{x:f.x-sx*1.6,z:f.z-sz*1.2});
 const choice=option(m,f,p,'Climb corner');
 assert.ok(choice);
 tick({...choice.command,pressId:1});
 assert.equal(f.mode,'perched');
 return choice;
}

test('all four corners in both venues and seats expose a real climb and a free descent',()=>{
 for(const venue of ['dome','turkey_dome'])for(const seat of [0,1])
  for(const sx of [-1,1])for(const sz of [-1,1]){
   const row=fixture(venue,seat),{m,f,p,tick}=row;
   climb(row,sx,sz);
   assert.equal(m.events.filter(e=>e.type==='climb'&&e.slot===seat).length,1);
   assert.equal(f.inputReceipts.filter(r=>r.pressId===1&&r.status==='started').length,1);
   assert.equal(arenaContextAdvice(m,f,p).action,'Climb down');
   assert.match(arenaContextAdvice(m,f,p).cue,/Climbing/);
   f.stamina=0;
   tick({act:'action',pressId:2});
   assert.equal(f.mode,'ready');
   assert.ok(!m.events.some(e=>e.type==='takeoff'));
   assert.equal(p.hp,100);
  }
});

test('all four rope sides offer native Exit and Return in both seats and venues',()=>{
 for(const venue of ['dome','turkey_dome'])for(const seat of [0,1])
  for(const [axis,sign] of [['x',-1],['x',1],['z',-1],['z',1]]){
   const {m,f,p,v,tick}=fixture(venue,seat);
   f[axis]=sign*(v[axis]-.4);f.stamina=0;
   const exit=option(m,f,p,'Exit ring');
   assert.ok(exit,`${venue}/${seat}/${axis}/${sign}`);
   tick({...exit.command,pressId:1});
   assert.equal(f.mode,'ring-out');
   assert.deepEqual(arenaContextCalls(m,f,p),[]);
   assert.match(arenaContextAdvice(m,f,p).cue,/Leaving the ring/);
   for(let i=0;i<38;i++)tick();
   assert.equal(f.mode,'ready');assert.equal(f.outside,true);
   const back=option(m,f,p,'Return to ring');
   assert.ok(back);
   tick({...back.command,pressId:2});
   assert.equal(f.mode,'ring-in');
   assert.match(arenaContextAdvice(m,f,p).cue,/Entering the ring/);
   for(let i=0;i<38;i++)tick();
   assert.equal(f.mode,'ready');assert.equal(f.outside,false);
   assert.equal(p.hp,100);
   assert.equal(m.events.filter(e=>e.type==='entry'||e.type==='exit').length,2);
  }
});

test('an explicit climb remains a climb through local assist and cover priority',()=>{
 for(const seat of [0,1])for(const guard of [false,true]){
  const row=fixture('dome',seat),{m,f,p,v,tick}=row;
  Object.assign(f,{x:v.x-.35,z:v.z-.35,hype:100});
  Object.assign(p,{mode:'down',age:30,duration:180,landed:true,x:f.x-.8,z:f.z});
  assert.equal(canContextCover(m,f,p),true);
  assert.equal(contextualChoice(m,f,p,{act:'action',x:0,z:0,guard}).word,'Cover');
  const climb=option(m,f,p,'Climb corner');assert.ok(climb);
  const aim={x:0,z:0,guard};
  const visible=callChoices(m,f,p,guidance(m,f,{},aim),guard,null);
  assert.deepEqual(visible.find(c=>c?.name==='Climb corner'),climb);
  assert.equal(option(m,f,p,'Exit ring'),undefined,'Exit cannot replace an eligible cover');
  assert.doesNotMatch(arenaContextAdvice(m,f,p).cue,/exit/);
  const sent=simpleCombatInput(m,f,p,climb.command,v,()=>false,canContextCover);
  assert.deepEqual(sent,climb.command);
  assert.deepEqual(contextualCommand(m,f,p,sent),climb.command);
  tick({...sent,pressId:1});
  assert.equal(f.mode,'perched');assert.equal(m.pin,null);assert.equal(f.hype,100);
 }
});

test('corner admission accounts for native movement before Action instead of promising a lost climb',()=>{
 for(const seat of [0,1]){
  const {m,f,p,v,tick}=fixture('dome',seat);
  Object.assign(f,{x:v.x-.649,z:v.z-.35});
  const choice=option(m,f,p,'Climb corner');assert.ok(choice);
  assert.equal(choice.command.x,0);assert.equal(choice.command.z,0);
  tick({...choice.command,pressId:1});assert.equal(f.mode,'perched');

  const other=fixture('dome',seat);
  Object.assign(other.f,{x:v.x-.649,z:v.z-.35,vx:-3});
  assert.equal(option(other.m,other.f,other.p,'Climb corner'),undefined);
  other.tick({act:'action',pressId:1});
  assert.equal(other.f.mode,'ring-out','The drifting neutral press reaches the native rope exit band');
  assert.ok(!other.m.events.some(e=>e.type==='climb'));

  const covered=fixture('dome',seat);
  Object.assign(covered.f,{x:v.x-.649,z:v.z-.35});
  Object.assign(covered.p,{mode:'down',age:30,duration:180,landed:true,x:covered.f.x-.8,z:covered.f.z});
  assert.equal(option(covered.m,covered.f,covered.p,'Climb corner'),undefined);
  covered.tick({act:'action',x:-1,z:-1,pressId:1});
  assert.equal(covered.f.mode,'cover','An inward press actually leaves this narrow corner band before admission');
 }
});

test('a held chair or bin keeps the legal perched bank and its actual aerial outcome',()=>{
 for(const seat of [0,1])for(const kind of ['chair','bin'])for(const guard of [false,true]){
  const row=fixture('dome',seat),{m,f,p,tick}=row;
  updatePiece(m,kind,{owner:seat,x:f.x,z:f.z,outside:false});
  climb(row);
  for(let i=0;i<20;i++)tick();
  const gear=heldPiece(m,seat),aim={x:0,z:0,guard};
  assert.equal(gear?.kind,kind);
  const visible=callChoices(m,f,p,guidance(m,f,{},aim),guard,gear);
  assert.deepEqual(visible.map(c=>c?.name),guard?['Flip elbow','Flip kick','Flip splash']:
   ['Elbow','Dive kick','Crossbody','Splash']);
  const choice=visible[guard?2:0],id=guard?'frog_splash':'aerial_elbow',stamina=f.stamina,hp=p.hp;
  tick({...choice.command,pressId:2});
  assert.equal(f.action,id);assert.equal(f.mode,'attack');assert.ok(f.airFrom);
  assert.equal(f.stamina,stamina-moves[id].staminaCost);
  assert.equal(f.inputReceipts.filter(r=>r.pressId===2&&r.status==='started'&&r.move===id).length,1);
  assert.deepEqual(callChoices(m,f,p,guidance(m,f,{},aim),guard,heldPiece(m,seat)),[]);
  for(let i=0;i<120&&f.mode==='attack';i++)tick();
  assert.ok(m.events.some(e=>e.type==='dive-hit'&&e.slot===seat));
  assert.ok(p.hp<hp);assert.equal(heldPiece(m,seat)?.kind,kind);
 }
});

function gripFixture(venue,seat,policy=null,mode='singles'){
 const m=createMatch({venue,mode,seed:7313,...(policy?{gripPolicy:policy}:{})});
 const f=m.players[seat],p=m.players[1-seat];
 Object.assign(f,{x:0,z:-.55,angle:0,stamina:100,speed:0,vx:0,vz:0});
 Object.assign(p,{x:0,z:.55,angle:Math.PI,stamina:100,speed:0,vx:0,vz:0});
 for(const [i,q] of m.players.entries())if(i>1)Object.assign(q,{x:i===2?-3:3,z:-2.5});
 const idle=Object.fromEntries(m.players.map(q=>[q.slot,{}]));
 const tick=command=>step(m,{...idle,[seat]:command??{}});
 tick({act:'grapple',pressId:1});
 assert.equal(f.mode,'grip');assert.equal(p.mode,'held');
 while(m.tick<f.gripReadyAt)tick();
 return {m,f,p,tick,idle};
}

test('guarded front grips expose real rope and corner whips without changing paid-release cost',()=>{
 for(const venue of ['dome','turkey_dome'])for(const seat of [0,1])
  for(const policy of [null,'entry-only-v2',gripPolicy])for(const index of [0,1]){
   const {m,f,p,tick}=gripFixture(venue,seat,policy);
   assert.equal(m.options.gripPolicy??null,policy);
   if(policy)f.stamina=0;
   const before=f.stamina,choices=arenaGripCalls(m,f,p,true);
   assert.deepEqual(choices.map(c=>c.name),['Irish whip','Corner whip']);
   const command=choices[index].command;
   assert.equal(command.guard,false);assert.equal(command.run,index===0);
   const transformed=simpleCombatInput(m,f,p,command,venues[venue],()=>false,canContextCover);
   assert.deepEqual(transformed,command);
   tick({...transformed,pressId:2});
   assert.equal(p.mode,'whipped');
   assert.equal(p.whip.corner,index===1);
   assert.equal(p.whip.over,false);
   assert.equal(f.stamina,before-(policy?0:8));
   assert.equal(m.events.filter(e=>e.type==='whip'&&e.slot===seat).length,1);
   assert.equal(f.inputReceipts.filter(r=>r.pressId===2&&r.status==='started').length,1);
   assert.equal(arenaGripCalls(m,f,p,true),null);
   for(let i=0;i<160&&!m.events.some(e=>e.type===(index?'buckles':'rope'));i++)tick();
   assert.ok(m.events.some(e=>e.type===(index?'buckles':'rope')));
  }
});

test('royale guarded grip exposes the existing elimination route in both seats',()=>{
 for(const seat of [0,1])for(const policy of ['entry-only-v2',gripPolicy]){
  const {m,f,p,tick}=gripFixture('dome',seat,policy,'royale');
  assert.equal(m.options.gripPolicy,policy);
  f.stamina=0;
  const choices=arenaGripCalls(m,f,p,true);
  assert.deepEqual(choices.map(c=>c.name),['Irish whip','Over ropes']);
  tick({...choices[1].command,pressId:2});
  assert.equal(p.mode,'whipped');assert.equal(p.whip.over,true);
  assert.equal(f.stamina,0,'an already-paid grip keeps its zero-reserve release');
  assert.equal(f.inputReceipts.filter(r=>r.pressId===2&&r.status==='started').length,1);
  for(let i=0;i<230&&!p.eliminated;i++)tick();
  assert.equal(p.eliminated,true);
  assert.ok(m.events.some(e=>e.type==='elimination'&&e.target===p.slot));
  assert.equal(m.phase,'live','other wrestlers remain active');
 }
});

test('rope-grip prompts refuse stale ownership, early settlement, fatigue and incompatible surfaces',()=>{
 const {m,f,p}=gripFixture('dome',0);
 assert.equal(arenaGripCalls(m,f,p,false),null);
 for(const patch of [{rear:true},{inside:{}},{commit:{}},{haul:{}},{turnStart:{}},{wire:{}},
  {outside:true},{stamina:7.99},{gripReadyAt:m.tick+2},{claspAt:m.tick},{age:f.duration-1}])
  assert.equal(arenaGripCalls(m,{...f,...patch},p,true),null);
 for(const patch of [{mode:'ready'},{target:p.slot},{outside:true},{eliminated:true}])
  assert.equal(arenaGripCalls(m,f,{...p,...patch},true),null);
 for(const venue of ['yard','backstage','underground'])
  assert.equal(arenaGripCalls({...m,options:{...m.options,venue}},f,p,true),null);
 for(const patch of [{version:38},{phase:'done'},{pin:{}},{lock:{}},{result:{}}])
  assert.equal(arenaGripCalls({...m,...patch},f,p,true),null);
 f.stamina=8;
 assert.equal(arenaGripCalls(m,f,p,true).length,2);
});

test('strict corner and rope bands never advertise a move from a stale or distant position',()=>{
 const {m,f,p,v}=fixture();
 f.x=v.x-.65;f.z=v.z-.35;
 assert.equal(option(m,f,p,'Climb corner'),undefined);
 f.x=v.x-.649;
 assert.ok(option(m,f,p,'Climb corner'));
 f.x=0;f.z=0;
 assert.equal(arenaContextCalls(m,f,p),null);
 f.x=v.x-1.001;
 assert.equal(option(m,f,p,'Exit ring'),undefined);
 f.x=v.x-.999;
 assert.ok(option(m,f,p,'Exit ring'));
 f.outside=true;f.x=v.x+1.551;
 assert.equal(option(m,f,p,'Return to ring'),undefined);
 f.x=v.x+1.549;
 assert.ok(option(m,f,p,'Return to ring'));
});

test('all four advertised perched dives start once, spend the native cost and resolve contact',()=>{
 const ids=['aerial_elbow','aerial_kick','aerial','frog_splash'];
 for(const venue of ['dome','turkey_dome'])for(const seat of [0,1])
  for(const [index,id] of ids.entries()){
   const row=fixture(venue,seat),{m,f,p,tick}=row;
   climb(row,seat?1:-1,index%2?1:-1);
   for(let i=0;i<20;i++)tick();
   const choices=arenaContextCalls(m,f,p);
   assert.deepEqual(choices.map(c=>c?.name),['Elbow','Dive kick','Crossbody','Splash']);
   const command=choices[index].command,before=f.stamina,hp=p.hp;
   const snapshot=JSON.stringify(m);
   assert.deepEqual(arenaContextCalls(m,f,p),choices);assert.equal(JSON.stringify(m),snapshot);
   tick({...command,pressId:2});
   assert.equal(f.action,id);assert.equal(f.mode,'attack');
   assert.ok(f.airFrom);assert.equal(f.stamina,before-moves[id].staminaCost);
   assert.equal(f.inputReceipts.filter(r=>r.pressId===2&&r.status==='started'&&r.move===id).length,1);
   assert.deepEqual(arenaContextCalls(m,f,p),[]);
   for(let i=0;i<120&&f.mode==='attack';i++)tick();
   assert.ok(m.events.some(e=>e.move===id&&e.outcome==='hit'),`${venue}/${seat}/${id}`);
   assert.ok(p.hp<hp);
   assert.ok(['ready','stun'].includes(f.mode));
  }
});

test('perched range, native stamina costs and expiry are re-evaluated without changing state',()=>{
 const row=fixture(),{m,f,p,tick}=row;
 climb(row);
 for(const stamina of [0,18.99,19,21.99,22,23.99,24]){
  f.stamina=stamina;
  const list=arenaContextCalls(m,f,p);
  assert.deepEqual(list.map(Boolean),[stamina>=19,stamina>=22,stamina>=24,stamina>=24]);
 }
 f.stamina=0;
 assert.match(arenaContextAdvice(m,f,p).cue,/Climb down to recover/);
 tick();assert.equal(f.stamina,0);
 f.stamina=100;
 p.x=f.x-8;p.z=f.z;
 assert.ok(!arenaContextCalls(m,f,p).some(Boolean));
 assert.match(arenaContextAdvice(m,f,p).cue,/out of reach/);
 p.x=f.x-2;
 f.age=f.duration-1;
 assert.deepEqual(arenaContextCalls(m,f,p),[]);
 assert.equal(arenaContextAdvice(m,f,p).action,'Wait');
 tick();assert.equal(f.mode,'ready');
 assert.equal(option(m,f,p,'Climb corner')?.command.act,'action');
});

test('held Guard reveals distinct native flip variants and preserves their exact identities',()=>{
 for(const venue of ['dome','turkey_dome'])for(const seat of [0,1])for(const index of [0,1,2]){
  const row=fixture(venue,seat),{m,f,p,tick}=row;
  climb(row);
  for(let i=0;i<20;i++)tick();
  const list=arenaContextCalls(m,f,p,true);
  assert.deepEqual(list.map(c=>c?.name),['Flip elbow','Flip kick','Flip splash']);
  assert.ok(list.every(c=>c.command.guard&&c.command.x===0&&c.command.z===0));
  const before=f.stamina,ids=['aerial_elbow','aerial_kick','frog_splash'];
  tick({...list[index].command,pressId:2});
  assert.equal(f.action,ids[index]);
  assert.equal(f.spring.flip,true);
  assert.equal(f.stamina,before-moves[ids[index]].staminaCost);
  assert.equal(m.events.filter(e=>e.type==='takeoff'&&/Somersault/.test(e.label)).length,1);
  assert.equal(f.inputReceipts.filter(r=>r.pressId===2&&r.status==='started').length,1);
 }
});

test('a downed target exposes one native flip splash instead of duplicate Kick and Grab offers',()=>{
 for(const seat of [0,1]){
  const row=fixture('dome',seat),{m,f,p,tick}=row;
  climb(row);
  Object.assign(p,{mode:'down',age:30,duration:180,landed:true,angle:0});
  const choices=arenaContextCalls(m,f,p,true);
  assert.deepEqual(choices.map(c=>c?.name??null),['Flip elbow',null,'Flip splash']);
  assert.equal(choices[2].command.act,'grapple');
  const kick=structuredClone(m);
  step(kick,{[seat]:{act:'kick',guard:true,pressId:2},[1-seat]:{}});
  assert.equal(kick.players[seat].action,'frog_splash','Guard+Kick is natively the same splash against a grounded rival');
  tick({...choices[2].command,pressId:2});
  assert.equal(f.action,'frog_splash');assert.equal(f.spring.flip,true);
  for(let i=0;i<120&&f.mode==='attack';i++)tick();
  assert.ok(m.events.some(e=>e.type==='dive-hit'&&e.slot===seat));
 }
});

test('arena prompts use the native command target without changing live target memory',()=>{
 for(const seat of [0,1]){
  const m=createMatch({rules:39,mode:'royale',venue:'dome',ids:['chad','dale','mondo','sonny'],seed:921});
  const f=m.players[seat],cached=m.players[1-seat],near=m.players[2],fourth=m.players[3],v=venues.dome;
  const idle=Object.fromEntries(m.players.map(q=>[q.slot,{}]));
  const tick=command=>step(m,{...idle,[seat]:command??{}});
  Object.assign(f,{x:v.x-.4,z:0,mode:'ready',angle:Math.PI/2,stamina:100,vx:0,vz:0,intentTarget:cached.slot});
  Object.assign(cached,{x:0,z:0,mode:'ready',outside:false});
  Object.assign(near,{x:f.x-.5,z:.5,mode:'down',age:30,duration:300,landed:true,outside:false});
  Object.assign(fourth,{x:-4,z:-3,mode:'ready',outside:false});
  const exit={act:'action',x:1,z:0,guard:false,run:false};
  const before=JSON.stringify(m);
  assert.equal(previewContextTarget(m,f,exit),near);
  assert.equal(option(m,f,cached,'Exit ring'),undefined);
  assert.equal(JSON.stringify(m),before);
  const native=structuredClone(m);
  step(native,{...idle,[seat]:{...exit,pressId:1}});
  assert.equal(native.players[seat].mode,'cover','The stale Exit label would actually cover the newly selected rival');

  Object.assign(f,{x:v.x-.35,z:v.z-.35,vx:0,vz:0,intentTarget:cached.slot});
  Object.assign(cached,{x:-4,z:-3,mode:'ready',outside:false});
  Object.assign(near,{x:f.x-1.6,z:f.z-1.2,mode:'ready',outside:false});
  const climb=option(m,f,cached,'Climb corner');assert.ok(climb);
  tick({...climb.command,pressId:1});assert.equal(f.mode,'perched');
  f.intentTarget=cached.slot;
  const perchedBefore=JSON.stringify(m),choices=arenaContextCalls(m,f,cached);
  assert.deepEqual(choices.map(c=>c?.name),['Elbow','Dive kick','Crossbody','Splash']);
  assert.equal(JSON.stringify(m),perchedBefore);
  tick({...choices[0].command,pressId:2});
  assert.equal(f.action,'aerial_elbow');assert.equal(f.target,near.slot);
  assert.equal(m.events.find(e=>e.type==='takeoff')?.target,near.slot);

  const unreachable=structuredClone(m),climber=unreachable.players[seat],old=unreachable.players[cached.slot],far=unreachable.players[near.slot];
  Object.assign(climber,{mode:'perched',age:20,duration:210,action:null,airFrom:null,
   x:v.x-.35,z:v.z-.35,angle:-Math.PI/2,intentTarget:old.slot});
  Object.assign(old,{x:climber.x+3.8,z:climber.z,mode:'ready',outside:true});
  Object.assign(far,{x:climber.x-7.6,z:climber.z,mode:'ready',outside:false});
  Object.assign(unreachable.players[3],{x:-4,z:-3,mode:'ready',outside:true});
  assert.equal(previewContextTarget(unreachable,climber,{act:'punch'}),far);
  assert.ok(!arenaContextCalls(unreachable,climber,old).some(Boolean));
  assert.match(arenaContextAdvice(unreachable,climber,old).cue,/out of reach/);
 }
});

test('all apron sides expose the exact next-tick pull-in window and finish a native save',()=>{
 for(const venue of ['dome','turkey_dome'])for(const seat of [0,1])
  for(const [axis,sign] of [['x',-1],['x',1],['z',-1],['z',1]])for(const age of [20,21,43,44]){
   const m=createMatch({mode:'royale',venue,seed:4817}),f=m.players[seat],p=m.players[1-seat],v=venues[venue];
   const line={x:0,z:0,nx:0,nz:0,owner:p.slot,[axis]:sign*v[axis],['n'+axis]:sign};
   Object.assign(f,{mode:'apron',age,duration:66,ropeLine:line,target:p.slot,x:line.x,z:line.z,stamina:0});
   const open=age>=21&&age<=43,choice=option(m,f,p,'Pull back in');
   assert.equal(!!choice,open);
   assert.equal(arenaContextAdvice(m,f,p).action,open?'Pull back in':'Wait');
   assert.equal(arenaContextAdvice(m,f,p).urgent,open);
   if(!open)continue;
   const idle=Object.fromEntries(m.players.map(q=>[q.slot,{}]));
   step(m,{...idle,[seat]:{...choice.command,pressId:1}});
   assert.equal(f.mode,'climb-in');assert.deepEqual(arenaContextCalls(m,f,p),[]);
   assert.equal(m.events.filter(e=>e.type==='rope-save'&&e.slot===seat).length,1);
   for(let i=0;i<24;i++)step(m,idle);
   assert.equal(f.mode,'ready');assert.equal(f.outside,false);assert.equal(f.eliminated,false);
   assert.equal(f.ropeLine,null);
  }
});

test('ringside diving uses the existing airborne floor transfer, not a fictional standing Fly',()=>{
 for(const venue of ['dome','turkey_dome'])for(const seat of [0,1])for(const index of [0,1,2,3]){
  const row=fixture(venue,seat),{m,f,p,v,tick}=row;
  climb(row,-1,1);
  for(let i=0;i<20;i++)tick();
  Object.assign(p,{x:-v.x-.9,z:f.z-1.3,outside:true});
  const command=arenaContextCalls(m,f,p)[index]?.command;assert.ok(command);
  tick({...command,pressId:2});
  assert.equal(f.airFrom.toOutside,true);
  assert.equal(f.airFrom.fromOutside,false);
  for(let i=0;i<110&&f.mode==='attack';i++)tick();
  assert.equal(f.outside,true);
  assert.ok(m.events.some(e=>e.type==='dive-hit'&&e.slot===seat),`${venue}/${seat}/${index}`);
 }
});

test('the advertised dives remain blockable and evadable with one accountable contact',()=>{
 for(const seat of [0,1])for(const index of [0,1,2,3])for(const defense of ['guard','dodge']){
  const row=fixture('dome',seat),{m,f,p,tick}=row;
  climb(row,-1,1);
  p.angle=Math.atan2(f.x-p.x,f.z-p.z);
  for(let i=0;i<20;i++)tick();
  const command=arenaContextCalls(m,f,p)[index].command;
  tick({...command,pressId:2});
  const id=f.action,wind=Math.ceil(moves[id].anticipationDuration*60);
  for(let i=0;i<120&&f.mode==='attack';i++)tick({},defense==='guard'?{guard:true}:
   f.age===wind-7?{act:'dodge',pressId:3}:{});
  const contacts=m.events.filter(e=>e.move===id&&e.attacker===seat&&e.outcome);
  assert.equal(contacts.length,1,`${seat}/${id}/${defense}`);
  assert.equal(contacts[0].outcome,defense==='guard'?'block':'miss');
  assert.ok(!m.events.some(e=>e.type==='dive-hit'));
  if(defense==='dodge')assert.equal(p.hp,100);
  else {
   assert.ok(p.hp<100&&p.hp>99,'only the existing block chip can be charged');
   assert.ok(Math.abs(100-p.hp-contacts[0].loss)<.006,'reported chip matches actual HP');
  }
  assert.ok(['ready','stun'].includes(f.mode));
 }
});

test('archived, occupied, eliminated, ringless and nonlive contexts never invent arena actions',()=>{
 const row=fixture(),{m,f,p,v}=row;
 Object.assign(f,{x:v.x-.35,z:v.z-.35});
 for(const patch of [{version:38},{phase:'done'},{result:{winner:0}},{pin:{}},{lock:{}},{standCount:{}},{intermission:{}}]){
  assert.equal(arenaContextCalls({...m,...patch},f,p),null);
  assert.equal(arenaContextAdvice({...m,...patch},f,p),null);
 }
 for(const patch of [{mode:'stun'},{mode:'down'},{mode:'throw'},{wire:{}},{surge:{}},{commit:{}},
  {runTicks:19},{rebound:1},{coast:1},{launch:{}},
  {eliminated:true},{x:NaN}])assert.equal(arenaContextCalls(m,{...f,...patch},p),null);
 assert.equal(arenaContextCalls(m,f,{...p,eliminated:true}),null);
 assert.equal(arenaContextCalls(m,f,{...p,wire:{}}),null);
 assert.equal(arenaContextCalls(m,f,null),null);
 for(const venue of ['yard','backstage','underground']){
  const noRing={...m,options:{...m.options,venue}};
  assert.equal(arenaContextCalls(noRing,f,p),null);
  assert.equal(arenaContextAdvice(noRing,f,p),null);
 }
 const entering={...p,mode:'ring-in'},crossingMatch={...m,players:m.players.map(q=>q.slot===p.slot?entering:q)};
 assert.equal(arenaContextCalls(crossingMatch,f,entering).some(c=>c?.name==='Exit ring'),false);
});

test('a playable apron pull preserves both controls until the opportunity closes',()=>{
 const m=createMatch({ids:['chad','dale'],rules:39,mode:'training',drill:'apron',seed:41123});
 const [f,p]=m.players;
 const tip=guidance(m,f,{}, {},p);
 assert.equal(tip.grab,'Pull out');
 assert.equal(tip.action,'Return');
 assert.match(tip.cue,/Grab feet to pull out/);
 assert.ok(option(m,f,p,'Return to ring'));
 assert.equal(arenaContextAdvice(m,f,p),null);
 const before=f.stamina;
 f.stamina=13;
 assert.match(arenaContextAdvice(m,f,p).cue,/Return through the ropes/);
 f.stamina=before;
 step(m,{0:{act:'grapple'}});
 assert.equal(f.matPlay?.id,'pull_out');
});
