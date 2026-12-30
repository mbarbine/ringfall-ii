// tests/prone-controls.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch,step} from '../src/simulation.js';
import {equipmentPolicy} from '../src/held-combat.js';
import {bindFloorPad,floorLayout,proneCalls} from '../src/prone-controls.js';
import {defenseBadge} from '../src/guard-response.js';
import {actions} from '../src/mat-exchange.js';
import {breakoutCue} from '../src/struggle.js';
import {enteringCover} from '../src/pin.js';
import {attachCalls} from '../src/call-pad.js';
import {callPanel} from './call-pad-fixture.js';

function fall(slot=0,range=1){
 const m=createMatch({mode:'singles',ids:['chad','dale'],venue:'dome',directRoutes:'ring-v2',equipmentPolicy,seed:42});
 const f=m.players[slot],p=m.players[1-slot];
 Object.assign(f,{mode:'down',landed:true,age:25,duration:170,x:0,z:0,angle:Math.PI/2,stamina:100});
 Object.assign(p,{x:range,z:0,angle:-Math.PI/2,stamina:100});
 const tick=(own={},other={})=>step(m,{[slot]:own,[1-slot]:other});
 const input={keys:{},aim:{x:0,z:0,guard:false}},root=callPanel(true);
 const refresh=attachCalls(root,input);
 const paint=()=>refresh(m,f,p,{},null,false);
 return {m,f,p,tick,layout:()=>floorLayout(m,f,p),paint,input,root};
}

for(const slot of [0,1]){
 test('fallen seat '+slot+' sees recovery at range, can crawl and roll up without a busy refusal',()=>{
  const {f,layout,tick,input,paint}=fall(slot,3);
  assert.deepEqual(layout().buttons,{guard:'Guard on rise',action:'Get up'});
  assert.equal(layout().stick,'Crawl');
  for(let i=0;i<8;i++)tick({x:-1});
  assert.ok(f.crawl.weight>0&&f.x<0);
  paint();
  const roll=input.resolveCall('call3');
  assert.equal(roll.act,'action');
  const start=f.x;
  tick({...roll,pressId:19});
  assert.equal(f.inputReceipts.at(-1).status,'started');
  assert.equal(f.inputReceipts.at(-1).move,'roll-rise');
  assert.equal(f.inputReceipts.filter(r=>r.pressId===19).length,1);
  assert.deepEqual(layout().buttons,{guard:'Guard on rise'});
  assert.equal(input.resolveCall('call3'),undefined);
  for(let i=0;i<65;i++)tick({guard:true});
  assert.ok(f.x<start-.6 && f.guard);
  assert.equal(f.mode,'ready');
  assert.equal(layout(),undefined);
 });

 test('both rise attacks occupy their original buttons only when usable in seat '+slot,()=>{
  for(const [i,act,id,cost] of [[0,'punch','spring_uppercut',12],[1,'kick','backspin_sweep',11]]){
   const {m,f,p,layout,tick,paint,input}=fall(slot);
   const key='call'+(i+1);
   paint();assert.equal(input.resolveCall(key).act,act);
   for(const [actor,prop,value] of [[p,'outside',true],[p,'x',1.56],[p,'mode','down'],
     [f,'cornerLanding',{}],[f,'hp',5],[f,'age',24],[f,'stamina',cost-.1],
     [f,'wake',{}],[f,'crawl',{roll:{}}],[p,'eliminated',true]]){
    const old=actor[prop];actor[prop]=value;
    assert.ok(!layout().buttons[act],prop);
    assert.equal(input.resolveCall(key),undefined,prop);
    actor[prop]=old;
   }
   assert.ok(layout().buttons[act]);f.stamina=cost;
   tick({act,pressId:9});
   assert.equal(f.mode,'attack');
   assert.equal(f.action,id);
   assert.equal(f.inputReceipts.at(-1).status,'started');
   assert.equal(floorLayout(m,f,p),undefined);
  }
 });

 test('each rise button stops at its own reach and never borrows the other slot in seat '+slot,()=>{
  const {p,layout,input,paint}=fall(slot,1.44);
  paint();
  assert.equal(input.resolveCall('call1').act,'punch');
  assert.equal(layout().buttons.punch,'Rise punch');
  p.x=1.441;
  assert.equal(input.resolveCall('call1'),undefined);
  assert.equal(layout().buttons.punch,undefined);
  p.x=1.55;
  paint();
  assert.equal(layout().buttons.kick,'Scissor kick');
  assert.equal(input.resolveCall('call2').act,'kick');
  p.x=1.56;
  assert.equal(layout().buttons.kick,undefined);
  assert.equal(input.resolveCall('call2'),undefined);
  assert.equal(input.resolveCall('call3').act,'action');
 });

 test('rise attacks reach a still target, respect a block and miss a retreat in seat '+slot,()=>{
  for(const [act,range,id] of [['punch',1.44,'spring_uppercut'],['kick',1.55,'backspin_sweep']]){
   for(const [outcome,other] of [['hit',{}],['block',{guard:true}],['short',{x:1,run:true}]]){
    const {m,f,p,tick,layout}=fall(slot,range);
    assert.ok(layout().buttons[act]);
    // Commit first so seat order cannot move the target out of the booking window.
    tick({act,pressId:21});
    assert.equal(f.action,id);
    for(let i=0;i<80;i++)tick({},other);
    const events=m.events.filter(e=>e.move===id&&e.outcome);
    assert.deepEqual(events.map(e=>e.outcome),[outcome],id);
    assert.equal(p.hp===100,outcome==='short');
    assert.equal(f.mode,'ready');
    assert.equal(f.inputReceipts.filter(r=>r.pressId===21).length,1);
   }
  }
 });

 test('the cover has an entry, an active escape and a clean release in seat '+slot,()=>{
  const {m,f,p,tick}=fall(slot);
  const pad=(a,b)=>floorLayout(m,a,b,{},breakoutCue(m,a));
  tick({},{act:'action'});
  assert.ok(enteringCover(m.pin));
  assert.deepEqual(pad(f,p).buttons,{});
  assert.deepEqual(pad(p,f).buttons,{});
  for(let i=0;i<100&&enteringCover(m.pin);i++)tick();
  assert.equal(pad(f,p).buttons.kick,'Kick out');
  assert.deepEqual(floorLayout(m,f,p,{},{out:true}).buttons,{});
  for(let i=0;i<90&&m.pin;i++)tick(i%4?{}:{act:'kick'});
  assert.equal(f.mode,'kickout');
  assert.equal(p.mode,'peel');
  assert.deepEqual(pad(f,p).buttons,{});
  assert.deepEqual(pad(p,f).buttons,{});
  for(let i=0;i<35;i++)tick();
  assert.equal(pad(f,p),undefined);
  assert.equal(pad(p,f),undefined);
 });

 test('a diving rival opens the real rolling dodge with its own cost in seat '+slot,()=>{
  const {m,f,p,layout,tick,paint,input}=fall(slot,2.3);
  Object.assign(p,{mode:'attack',target:slot,action:'frog_splash',age:3,duration:120,
    airFrom:{x:p.x,z:p.z,dx:-2.3,dz:0}});
  const before=JSON.stringify(m);
  assert.equal(proneCalls(m,f,p)[2].name,'Roll clear');
  assert.equal(JSON.stringify(m),before);
  paint();
  const cmd=input.resolveCall('call3');assert.equal(cmd.act,'dodge');
  tick(cmd);
  assert.ok(f.crawl?.roll);assert.ok(f.stamina<=91);
  assert.deepEqual(layout().buttons,{});
 });

 test('paired defense replaces the free recovery controls and keeps timed block and roll in seat '+slot,()=>{
  for(const guard of [false,true]){
   const {m,f,p,tick,layout}=fall(slot,1.9);
   Object.assign(f,{x:0,z:.55,angle:0});
   Object.assign(p,{x:0,z:-1.35,angle:0});
   tick({},{act:'punch'});
   assert.equal(f.mode,'grounded');
   assert.equal(layout().buttons.guard,'Block');
   assert.equal(layout().buttons.kick,'Roll away');
   assert.equal(layout().buttons.punch,undefined);
   if(guard){
    while(f.age<actions.elbow_drop.contact&&f.mode==='grounded')tick({guard});
    assert.ok(m.events.some(e=>e.outcome==='block'));
    assert.equal(defenseBadge(m,f),'Blocked');
   }else{
    tick({act:'kick'});
    assert.ok(f.matPlay.evade);
    assert.deepEqual(layout().buttons,{});
   }
  }
 });
}

test('a fall cannot advertise a stale strike through a count, pin or drill reset',()=>{
 const {m,f,p,layout,paint,input}=fall();
 paint();
 assert.equal(input.resolveCall('call1').act,'punch');
 m.standCount={defender:f.slot};
 assert.deepEqual(layout().buttons,{action:'Get up'});
 assert.equal(input.resolveCall('call1'),undefined);
 m.standCount=null;
 m.pin={defender:f.slot};
 assert.deepEqual(layout().buttons,{action:'Kick out'});
 m.pin=null;m.result={winner:p.slot};
 assert.deepEqual(layout().buttons,{});
 m.result=null;
 f.age=f.duration-1;
 assert.deepEqual(layout().buttons,{guard:'Guard on rise'});
});

test('a blocked mount keeps its one-touch bridge and the original Guard plus Grab input',()=>{
 const {m,f,p,tick,layout,paint,input,root}=fall();
 Object.assign(f,{x:0,z:.55,angle:0});
 Object.assign(p,{x:0,z:-1.35,angle:0});
 tick({},{act:'punch',guard:true});
 while(f.mode==='grounded'&&f.age<actions.mount.contact)tick({guard:true});
 assert.equal(layout().buttons.guard,'Block');
 paint();
 const i=root.buttons.findIndex(b=>!b.hidden&&b.textContent==='Bridge out');
 assert.ok(i>=0);
 const bridge=input.resolveCall('call'+(i+1));
 assert.equal(bridge.act,'grapple');
 assert.equal(bridge.guard,true);
 tick(bridge);
 assert.ok(f.matPlay.bridge);
 assert.ok(m.events.some(e=>e.move==='bridge_escape'));
});

test('a retained replay can close an active floor pad and restore every locked target',()=>{
 const element=()=>({
  attrs:new Map(),disabled:false,
  setAttribute(k,v){this.attrs.set(k,v);},
  getAttribute(k){return this.attrs.get(k);},
  toggleAttribute(k,v){if(v)this.attrs.set(k,'');else this.attrs.delete(k);},
  hasAttribute(k){return this.attrs.has(k);}
 });
 const game=element(),stick=element(),caption=element();
 stick.setAttribute('aria-label','Walk');
 game.querySelector=()=>stick;stick.querySelector=()=>caption;
 const pad=Object.fromEntries(['punch','kick','grapple','guard','action','jump'].map(k=>[k,element()]));
 const trays=[];
 const paint=bindFloorPad(game,pad,{openTray:v=>trays.push(v)});
 for(const dismissal of [false,null,undefined]){
  paint({buttons:{grapple:'Break hold'},clutch:{ready:false}});
  assert.ok(pad.grapple.disabled);
  assert.ok(game.hasAttribute('data-clutch'));
  paint(dismissal);
  for(const el of Object.values(pad)){
   assert.equal(el.disabled,false);
   assert.ok(!el.hasAttribute('data-resting')&&!el.hasAttribute('data-beat-wait'));
  }
  assert.ok(!game.hasAttribute('data-clutch')&&!game.hasAttribute('data-floor'));
  assert.equal(stick.getAttribute('aria-label'),'Walk');
 }
 assert.deepEqual(trays,[false,false,false]);
});
