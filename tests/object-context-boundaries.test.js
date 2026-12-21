// tests/object-context-boundaries.test.js
// Named pickups must survive the native movement that precedes admission.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch,step} from '../src/simulation.js';
import {objectContext,objectLiftPriority} from '../src/object-context-calls.js';
import {attachCalls} from '../src/call-pad.js';
import {guidance} from '../src/controls.js';
import {heldPiece,loosePiece,updatePiece} from '../src/environment.js';
import {callPanel} from './call-pad-fixture.js';
import {contextualChoice} from '../src/context-command.js';
import {fighters,moves} from '../src/league.js';
import {releaseTick} from '../src/carry.js';
import {gripPolicy} from '../src/grip-policy.js';
import {envSwingMove} from '../src/environment-moves.js';

function fixture({seat=0,start=.72,direction=1,objects=[['bin',0]],movementTuning,kineticPolicy}={}){
  const m=createMatch({rules:39,mode:'singles',venue:'yard',ids:['chad','dale'],seed:921,
    closeStart:true,...(movementTuning?{movementTuning}:{}),...(kineticPolicy?{kineticPolicy}:{})});
  const f=m.players[seat],p=m.players[1-seat];
  Object.assign(f,{x:start*direction,z:0,angle:0,mode:'ready',stamina:100,outside:false,vx:0,vz:0});
  Object.assign(p,{x:0,z:5,mode:'ready',stamina:100,outside:false,vx:0,vz:0});
  m.table.broken=true;m.objects=m.objects.filter(o=>objects.some(([kind])=>kind===o.kind));
  for(const [kind,x] of objects)updatePiece(m,kind,{x:x*direction,z:0,outside:false,owner:null});
  const play=(command={})=>step(m,{[seat]:command,[1-seat]:{}});
  const walk=count=>{for(let i=0;i<count;i++)play({x:direction,z:0});};
  const guide=()=>objectContext(m,f,p);
  return {m,f,p,play,walk,guide,seat};
}

const pickup=guide=>guide?.calls?.find(call=>call.id?.startsWith('pickup:'));
function assertNativeOffer(m,seat,call){
  const actual=structuredClone(m);
  const inputs=Object.fromEntries(actual.players.map(actor=>[actor.slot,{}]));
  inputs[seat]={...call.command,pressId:100};step(actual,inputs);
  const actor=actual.players[seat];
  assert.equal(actor.mode,'pickup','The named command must reach native pickup admission');
  assert.equal(actor.objectMove?.kind,call.id.slice('pickup:'.length),'Movement must preserve the named object');
  assert.equal(actor.inputReceipts.filter(r=>r.pressId===100&&r.status==='started').length,1);
  return actual;
}

test('a moving bin at the reach boundary receives a settle cue instead of a rejected pickup offer',()=>{
  const {m,f,p,walk,guide}=fixture();walk(10);
  const piece=loosePiece(m,f);assert.equal(piece.kind,'bin');
  assert.ok(Math.hypot(f.x-piece.x,f.z-piece.z)<1.25);
  const before=JSON.stringify(m),context=guide();
  assert.equal(pickup(context),undefined);assert.equal(context.primary,'Gear');
  assert.match(context.cue,/Settle your footing/);assert.equal(JSON.stringify(m),before);
  const native=structuredClone(m);step(native,{0:{act:'prop',pressId:100},1:{}});
  assert.equal(native.players[0].mode,'ready','The underlying movement and pickup radius remain authoritative');
  assert.equal(native.players[0].inputReceipts.at(-1).reason,'unavailable');
  assert.equal(heldPiece(native,f.slot),undefined);assert.equal(p.mode,'ready');
});

test('the chair label waits when neutral momentum would acquire a different nearby prop',()=>{
  const {m,f,walk,guide}=fixture({start:-.425,objects:[['chair',-1.2],['bin',1.2]]});walk(8);
  assert.equal(loosePiece(m,f).kind,'chair');
  const context=guide();assert.equal(pickup(context),undefined);assert.match(context.cue,/Settle your footing/);
  const native=structuredClone(m);step(native,{0:{act:'prop',pressId:100},1:{}});
  assert.equal(native.players[0].mode,'pickup');assert.equal(native.players[0].objectMove.kind,'bin');
  assert.equal(native.events.at(-1).type,'gear-reach');
});

test('settling restores the correct named object and completes exactly one native pickup',()=>{
  const {m,f,walk,guide,play}=fixture({start:-.425,objects:[['chair',-1.2],['bin',1.2]]});walk(8);
  assert.equal(pickup(guide()),undefined);
  let call;
  for(let i=0;i<30&&!call;i++){
    play();assert.equal(f.mode,'ready');assert.equal(heldPiece(m,f.slot),undefined);
    call=pickup(guide());
  }
  assert.equal(call?.id,'pickup:bin');play({...call.command,pressId:100});
  for(let i=0;i<16;i++)play();
  assert.equal(heldPiece(m,f.slot)?.kind,'bin');assert.equal(m.objects.find(o=>o.kind==='chair').owner,null);
  assert.equal(m.events.filter(event=>event.type==='gear-reach').length,1);
  assert.equal(m.events.filter(event=>event.type==='pickup').length,1);
  assert.equal(f.inputReceipts.filter(receipt=>receipt.pressId===100&&receipt.status==='started').length,1);
});

test('painted pickup commands expire when real walking enters the reach or identity ambiguity band',()=>{
  for(const config of [{ticks:10},{start:-.425,objects:[['chair',-1.2],['bin',1.2]],ticks:8}]){
    const {m,f,p,walk}=fixture(config),root=callPanel(true),input={aim:{x:0,z:0,guard:false},keys:{}};
    const paint=attachCalls(root,input);
    paint(m,f,p,guidance(m,f,input.keys,input.aim),heldPiece(m,f.slot),false,false);
    const at=root.buttons.findIndex(button=>button.textContent.startsWith('Pick up '));
    assert.ok(at>=0);const key='call'+(at+1);assert.equal(input.resolveCall(key)?.act,'prop');
    walk(config.ticks);
    const before=JSON.stringify(m);assert.equal(input.resolveCall(key),undefined);
    assert.equal(JSON.stringify(m),before,'Revalidating a stale label cannot move or retarget the simulation');
  }
});

test('every offered pickup stays reachable across both seats, both directions and optional movement profiles',()=>{
  for(const seat of [0,1])for(const direction of [-1,1])for(const kind of ['chair','bin'])
  for(const movementTuning of [null,{version:1,stoppingDistance:.9},{version:2,stoppingDistance:.9,tractionScale:.7}]){
    const {m,f,guide,walk}=fixture({seat,direction,objects:[[kind,0]],movementTuning});
    let offers=0;
    for(let i=0;i<24;i++){
      const before=JSON.stringify(m),call=pickup(guide());assert.equal(JSON.stringify(m),before);
      if(call){assertNativeOffer(m,seat,call);offers++;}
      walk(1);if(direction*f.x>1.45)break;
    }
    assert.ok(offers>0,JSON.stringify({seat,direction,kind,movementTuning})+' must retain ordinary pickup discovery');
  }
});

test('every offered prop keeps its identity while walking between two objects under each movement profile',()=>{
  for(const seat of [0,1])for(const direction of [-1,1])
  for(const movementTuning of [null,{version:1,stoppingDistance:.9},{version:2,stoppingDistance:.9,tractionScale:.7}]){
    const {m,f,guide,walk}=fixture({seat,direction,start:-.425,objects:[['chair',-1.2],['bin',1.2]],movementTuning});
    let offers=0;
    for(let i=0;i<24;i++){
      const call=pickup(guide());if(call){assertNativeOffer(m,seat,call);offers++;}
      walk(1);if(direction*f.x>.5)break;
    }
    assert.ok(offers>0,'The identity bound must preserve ordinary acquisition on each approach');
  }
});

test('unavailable nearby props do not create a false moving pickup ambiguity',()=>{
  const base=fixture({start:0,objects:[['chair',-3],['bin',3]]});base.walk(6);
  const {m,f}=base;
  updatePiece(m,'chair',{x:f.x,z:f.z+1.05});updatePiece(m,'bin',{x:f.x,z:f.z-1.06});
  assert.equal(pickup(base.guide()),undefined,'Two eligible near-ties need a brief settle cue');
  for(const patch of [{owner:1},{pickup:{slot:1,t:m.tick,at:m.tick+15}},{flight:{}},{brokenAt:0},{outside:true}]){
    const copy=structuredClone(m);updatePiece(copy,'bin',patch);
    const call=pickup(objectContext(copy,copy.players[0],copy.players[1]));
    assert.equal(call?.id,'pickup:chair',JSON.stringify(patch));assertNativeOffer(copy,0,call);
  }
});

test('stationary pickup ties preserve native selection and exact reach remains unchanged',()=>{
  for(const seat of [0,1]){
    const {m,f,p}=fixture({seat,start:0,objects:[['chair',-1.1],['bin',1.1]]});
    const call=pickup(objectContext(m,f,p));assert.equal(call.id,'pickup:chair');assertNativeOffer(m,seat,call);
    updatePiece(m,'chair',{x:-1.25});updatePiece(m,'bin',{x:1.25});
    assert.equal(pickup(objectContext(m,f,p)),undefined);
  }
});

test('a directional primary caption waits at the edge while its neutral pickup shortcut remains valid',()=>{
  for(const seat of [0,1])for(const direction of [-1,1]){
    const {m,f,p}=fixture({seat,direction,start:1.24});
    const aim={x:direction,z:0,guard:false,run:false},context=objectContext(m,f,p,false,aim);
    const call=pickup(context);assert.equal(call.id,'pickup:bin');assertNativeOffer(m,seat,call);
    assert.equal(contextualChoice(m,f,p,{...aim,act:'action'}).word,'Pick up');
    assert.equal(context.primary,'Gear');assert.match(context.cue,/Release movement for Action/);
    const native=structuredClone(m);step(native,{[seat]:{...aim,act:'action',pressId:100},[1-seat]:{}});
    assert.equal(native.players[seat].mode,'ready');assert.equal(native.players[seat].inputReceipts.at(-1).reason,'unavailable');
  }
});

test('primary steering cannot promise one prop when its direction selects another after movement',()=>{
  for(const seat of [0,1])for(const direction of [-1,1]){
    const {m,f,p}=fixture({seat,direction,start:-.01,objects:[['chair',-1.2],['bin',1.2]]});
    const aim={x:direction,z:0,guard:false,run:false},context=objectContext(m,f,p,false,aim);
    const call=pickup(context);assert.equal(call.id,'pickup:chair');assertNativeOffer(m,seat,call);
    assert.equal(context.primary,'Gear');
    const native=structuredClone(m);step(native,{[seat]:{...aim,act:'action',pressId:100},[1-seat]:{}});
    assert.equal(native.players[seat].mode,'pickup');assert.equal(native.players[seat].objectMove.kind,'bin');
  }
});

test('primary steering across lift reach keeps a neutral pickup or lift distinct from the live-stick Action',()=>{
  for(const seat of [0,1])for(const entering of [false,true]){
    const {m,f,p}=fixture({seat,start:0,objects:[['chair',.65]]});m.options.format='brawl';
    Object.assign(p,{x:0,z:entering?1.56:1.54,mode:'down',age:30,duration:300,landed:true});
    const aim={x:0,z:entering?1:-1,guard:false,run:false},context=objectContext(m,f,p,false,aim);
    assert.equal(context.primary,'Gear');assert.equal(objectLiftPriority(m,f,p),!entering);
    if(entering)assertNativeOffer(m,seat,pickup(context));else assert.equal(context.calls,null);
    const native=structuredClone(m);step(native,{[seat]:{...aim,act:'action',pressId:100},[1-seat]:{}});
    assert.equal(native.players[seat].mode,entering?'carrier':'pickup');
  }
});

function thirdPartyStrike(seat){
  const m=createMatch({rules:39,mode:'royale',venue:'yard',ids:['chad','dale','mondo','sonny'],seed:921,closeStart:true});
  const f=m.players[seat],p=m.players[1-seat],attacker=m.players[2],fourth=m.players[3];
  for(const [actor,x,z] of [[f,0,0],[p,0,1.56],[attacker,0,2.56],[fourth,5,5]])
    Object.assign(actor,{x,z,angle:actor===attacker?Math.PI:0,vx:0,vz:0,mode:'ready',stamina:100,hp:100,poise:100,outside:false});
  p.poise=1;f.intentTarget=p.slot;attacker.intentTarget=p.slot;m.table.broken=true;
  m.objects=m.objects.filter(o=>o.kind==='chair');updatePiece(m,'chair',{x:.65,z:0,outside:false,owner:null});
  const play=(command={})=>step(m,{0:{},1:{},2:{},3:{},[seat]:command});
  step(m,{0:{},1:{},2:{act:'punch',x:0,z:-1,pressId:1},3:{}});
  return {m,f,p,play};
}

test('a native third-party knockdown cannot turn an earlier-seat rival recovery into an advertised pickup',()=>{
  for(const seat of [0,1]){
    const {m,f,p,play}=thirdPartyStrike(seat);
    for(let i=0;i<60&&p.mode!=='down';i++)play();
    assert.equal(p.mode,'down');assert.ok(p.reaction);assert.equal(m.events.at(-1).move,'uppercut');
    assert.equal(objectLiftPriority(m,f,p),false);assert.equal(f.vx,0);assert.equal(f.vz,0);
    const before=JSON.stringify(m),context=objectContext(m,f,p);assert.equal(JSON.stringify(m),before);
    if(seat===0){assert.equal(pickup(context)?.id,'pickup:chair');assertNativeOffer(m,seat,pickup(context));}
    else {assert.equal(pickup(context),undefined);assert.equal(context.primary,'Gear');assert.match(context.cue,/Settle your footing/);}
    play({act:'prop',x:0,z:0,guard:false,run:false,pressId:100});
    assert.equal(f.mode,seat===0?'pickup':'carrier','The native array order determines when recovery changes lift priority');
    if(seat===1)assert.equal(f.target,p.slot);
  }
});

test('a painted pickup is invalidated by actual opponent knockback before the next paint',()=>{
  const {m,f,p,play}=thirdPartyStrike(1),root=callPanel(true),input={aim:{x:0,z:0,guard:false},keys:{}};
  attachCalls(root,input)(m,f,p,guidance(m,f,input.keys,input.aim),heldPiece(m,f.slot),false,false);
  const at=root.buttons.findIndex(button=>button.textContent==='Pick up chair');assert.ok(at>=0);
  const key='call'+(at+1);assert.equal(input.resolveCall(key)?.act,'prop');
  for(let i=0;i<60&&p.mode!=='down';i++)play();
  const before=JSON.stringify(m);assert.equal(input.resolveCall(key),undefined);assert.equal(JSON.stringify(m),before);
});

function carryFixture(seat,stamina=12){
  const x=fixture({seat,start:0,objects:[]});x.f.stamina=stamina;
  Object.assign(x.p,{x:0,z:1.2,mode:'down',age:30,duration:300,landed:true,hp:100});
  x.play({act:'prop',pressId:1});assert.equal(x.f.mode,'carrier');return x;
}

const carryDrain=(f,p)=>(1/60)*(3.6+fighters[p.id].physics.massKg/fighters[f.id].physics.massKg*2.1);

test('ordinary carries cannot advertise a release that their existing maintenance will outlast',()=>{
  for(const seat of [0,1]){
    const {m,f,p,play}=carryFixture(seat),context=objectContext(m,f,p);
    assert.equal(context.calls.length,4);assert.ok(context.calls.every(call=>call.enabled===false&&call.reason.includes('stamina')));
    assert.match(context.cue,/Carry will end before the release/);
    play({...context.calls[0].command,pressId:2});
    assert.equal(f.rack.id,'powerbomb','Native keyboard input may still queue the unchanged command');
    for(let i=0;i<50&&f.mode==='carrier';i++)play();
    assert.equal(f.mode,'stun');assert.equal(f.stamina,0);
    assert.ok(f.inputReceipts.some(receipt=>receipt.pressId===2&&receipt.status==='canceled'));
    assert.equal(m.events.some(event=>event.type==='lift'||event.type==='throw'),false);
  }
});

test('a queued low-reserve carry retains a usable Cancel release command',()=>{
  for(const seat of [0,1]){
    const {m,f,p,play}=carryFixture(seat);play({act:'punch',pressId:2});
    const context=objectContext(m,f,p),cancel=context.calls.find(call=>call.id==='carry:cancel');
    assert.ok(cancel);assert.notEqual(cancel.enabled,false);
    assert.ok(context.calls.filter(call=>call!==cancel).every(call=>call.enabled===false));
    play({...cancel.command,pressId:3});assert.equal(f.mode,'carrier');assert.equal(f.rack.id,undefined);
    assert.ok(f.inputReceipts.some(receipt=>receipt.pressId===2&&receipt.status==='canceled'&&receipt.reason==='defense'));
    assert.ok(f.inputReceipts.some(receipt=>receipt.pressId===3&&receipt.status==='started'&&receipt.reason==='release-canceled'));
  }
});

test('the ordinary carry release reserve matches native maintenance on both sides of its boundary',()=>{
  for(const seat of [0,1])for(const enough of [false,true]){
    const initial=fixture({seat,start:0,objects:[]}),drain=carryDrain(initial.f,initial.p);
    const {m,f,p,play}=carryFixture(seat,9+releaseTick*drain+(enough?1e-5:-1e-5)-.2);
    const call=objectContext(m,f,p).calls[0];assert.equal(call.enabled!==false,enough);
    play({...call.command,pressId:2});for(let i=0;i<50&&f.mode==='carrier';i++)play();
    assert.equal(f.mode,enough?'throw':'stun');
    assert.equal(f.inputReceipts.some(receipt=>receipt.pressId===2&&receipt.status==='started'&&receipt.move==='powerbomb'),enough);
  }
});

test('a native paid grip carry keeps its zero-reserve releases in both Guard banks',()=>{
  for(const seat of [0,1])for(const guard of [false,true]){
    const {m,f,p,play}=fixture({seat,start:0,objects:[]});m.options.gripPolicy=gripPolicy;p.z=1.2;
    play({act:'grapple',pressId:1});for(let i=0;i<24;i++)play();
    assert.equal(f.mode,'grip');f.stamina=0;
    play({act:'prop',pressId:2});assert.equal(f.mode,'carrier');assert.equal(f.gripCarry,true);assert.equal(f.stamina,0);
    const context=objectContext(m,f,p,guard);assert.equal(context.calls.length,4);
    assert.ok(context.calls.every(call=>call.enabled!==false));const call=context.calls[0];
    play({...call.command,pressId:3});for(let i=0;i<50&&f.mode==='carrier';i++)play();
    assert.equal(f.mode,'throw');assert.equal(f.action,call.id.slice('carry:'.length));assert.equal(f.stamina,0);
    assert.equal(f.inputReceipts.filter(receipt=>receipt.pressId===3&&receipt.status==='started').length,1);
  }
});

test('marked kinetic recovery cannot fund an object strike or primary Lift on its action tick',()=>{
  for(const seat of [0,1])for(const marked of [false,true]){
    const {m,f,p,play}=fixture({seat,start:0,objects:[['chair',.65]],kineticPolicy:marked?'recovery-v1':undefined});
    updatePiece(m,'chair',{owner:seat});const id=envSwingMove('chair',false);f.stamina=moves[id].staminaCost-.1;
    const call=objectContext(m,f,p).calls[0];assert.equal(call.enabled,!marked);
    play({...call.command,pressId:1});assert.equal(f.action===id,!marked);

    const lift=fixture({seat,start:0,objects:[['chair',.65]],kineticPolicy:marked?'recovery-v1':undefined});
    lift.m.options.format='brawl';lift.f.stamina=11.9;
    Object.assign(lift.p,{x:0,z:1.2,mode:'down',age:30,duration:300,landed:true});
    assert.equal(objectContext(lift.m,lift.f,lift.p).primary,marked?'Lift · tired':'Lift');
    lift.play({act:'action',pressId:1});assert.equal(lift.f.mode,marked?'ready':'carrier');
  }
});
