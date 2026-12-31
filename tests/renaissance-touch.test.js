import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch,step} from '../src/simulation.js';
import {moveAt} from '../src/league.js';
import {bindPrimaryContext,visibleWindup} from '../src/input-feedback.js';
import {kineticPolicy} from '../src/kinetic-recovery.js';
import {observeNativeTouch} from './browser/native-touch-observer.mjs';

const fresh=()=>createMatch({rules:39,mode:'singles',ids:['chad','dale'],closeStart:true,seed:424,kineticPolicy});
for(const seat of [0,1])test('a live windup can warn the defending thumb until contact · seat '+seat,()=>{
 const m=fresh(),other=1-seat,p=m.players[seat],rival=m.players[other];
 assert.equal(visibleWindup(m,p),'');
 step(m,{[seat]:{},[other]:{act:'punch',pressId:1}});
 assert.equal(rival.mode,'attack');
 const first=structuredClone(m),target=first.players[seat];
 assert.equal(visibleWindup(m,p),'guard');assert.equal(visibleWindup(m,rival),'');
 assert.deepEqual(m,first);
 for(const patch of [{stamina:1},{guard:true},{mode:'attack'},{mode:'stun'},{climb:{}}])
  assert.equal(visibleWindup(first,{...target,...patch}),'committed');
 for(const patch of [{phase:'result'},{version:38},{options:{mode:'online'}},{lock:{}},{pin:{}},{intermission:true}])
  assert.equal(visibleWindup({...first,...patch},target),'');
 for(const patch of [{target:other},{mode:'ready'},{hit:true},{action:'unknown'},{outside:!p.outside}]){
  const clone=structuredClone(first);Object.assign(clone.players[other],patch);
  assert.equal(visibleWindup(clone,clone.players[seat]),'');
 }
 const age=Math.ceil(moveAt(rival.action,m.version).anticipationDuration*60);
 for(let i=0;i<=age&&rival.age<age;i++)step(m,{0:{},1:{}});
 assert.equal(visibleWindup(m,p),'');assert.equal(rival.age,age);
});
test('a native down on the retired slot is diagnostic only and cannot satisfy the delivery gate',t=>{
 const listeners={},saved=Object.getOwnPropertyDescriptor(globalThis,'window'),doc=Object.getOwnPropertyDescriptor(globalThis,'document');
 const replace=(key,value)=>Object.defineProperty(globalThis,key,{configurable:true,value});
 t.after(()=>{
  for(const [key,d] of [['window',saved],['document',doc]])if(d)Object.defineProperty(globalThis,key,d);else delete globalThis[key];
 });
 const game={hasAttribute:a=>a==='data-floor',dataset:{}};
 replace('window',{addEventListener:(type,fn)=>{listeners[type]=fn;}});
 replace('document',{getElementById:()=>game});
 observeNativeTouch();
 const event={pointerType:'touch',type:'pointerdown',isTrusted:true,pointerId:4,clientX:276,clientY:729,timeStamp:100,
  target:{closest:key=>key==='#game'?game:null}};
 listeners.pointerdown(event);
 const a=window.frwfNativeTouchEvidence();
 assert.deepEqual(a.events,[]);assert.deepEqual(a.activePointers,[]);
 assert.equal(a.outside.length,1);assert(a.outside[0].floor);assert.equal(a.outside[0].x,276);
 a.outside[0].floor=false;
 assert(window.frwfNativeTouchEvidence().outside[0].floor);
 const target={closest:()=>({dataset:{control:'kick'}})};
 listeners.pointerdown({...event,pointerId:5,target});
 listeners.pointerup({...event,pointerId:5,type:'pointerup'});
 const b=window.frwfNativeTouchEvidence();
 assert.deepEqual(b.events.map(e=>[e.type,e.action]),[['pointerdown','kick'],['pointerup','kick']]);
 assert.equal(b.outside.length,1);assert.deepEqual(b.activePointers,[]);
});

for(const seat of [0,1])test('each visible pair names its own actions and releases the group · seat '+seat,()=>{
 const m=fresh(),p=m.players[seat],r=m.players[1-seat];
 const game={dataset:{},hasAttribute:k=>k==='data-pair'&&!!game.dataset.pair,
  removeAttribute:k=>{assert.equal(k,'data-pair');delete game.dataset.pair;}};
 const base='Primary combat actions';
 let label=base,writes=0;
 const buttons={getAttribute:key=>{assert.equal(key,'aria-label');return label;},
   setAttribute:(key,value)=>{assert.equal(key,'aria-label');label=value;writes++;}};
 const show=bindPrimaryContext(game,buttons);
 show(m,p);assert.equal(writes,0);
 for(const [mode,peer,name] of [['grip','held','Grapple actions'],['held','grip','Grapple defense'],
   ['carrier','carried','Carry actions'],['carried','carrier','Carry defense'],
   ['throw','thrown','Throw actions'],['thrown','throw','Throw defense']]){
  Object.assign(p,{mode,target:r.slot});Object.assign(r,{mode:peer,target:p.slot});
  const state=structuredClone(m),count=writes;
  show(m,p);show(m,p);
  assert.equal(label,name);assert.equal(game.dataset.pair,mode);assert.equal(writes,count+1);
  assert.deepEqual(m,state);
  show(m,{...p,target:p.slot});assert.equal(label,base);assert.equal(game.dataset.pair,undefined);
  for(const edit of [{version:38},{lock:{}},{phase:'result'},{intermission:true},{pin:{}},{standCount:{}}]){
   show({...m,...edit},p);assert.equal(label,base);
  }
  show(m,p);show(m,p,{clutch:{}});
  assert.equal(label,'Submission actions');assert.equal(game.dataset.pair,undefined);
  show({...m,pin:{}},p,{});assert.equal(label,'Pin actions');
  show(m,p,{});assert.equal(label,'Ground actions');
  show({...m,phase:'result'},p);assert.equal(label,base);
 }
});
