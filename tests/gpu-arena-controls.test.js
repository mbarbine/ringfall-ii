// tests/gpu-arena-controls.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaControls} from '../src/gpu-arena-controls.js';

const neutral={x:0,z:0,run:false,guard:false,act:null};
function fixture(t){
 const saved=Object.fromEntries(['window','document','navigator'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const win=new EventTarget(),doc=new EventTarget(),root=new EventTarget();
 let active=true,focused=true,pads=[],polls=0,denied=false;
 doc.hidden=false;doc.hasFocus=()=>focused;
 const nav={getGamepads(){polls++;if(denied)throw new DOMException("Gamepad permission blocked","SecurityError");return pads;}};
 for(const [k,value] of Object.entries({window:win,document:doc,navigator:nav}))Object.defineProperty(globalThis,k,{configurable:true,value});
 const controls=arenaControls(root,()=>active);
 t.after(()=>{controls.dispose();for(const [k,descriptor] of Object.entries(saved)){
  if(descriptor)Object.defineProperty(globalThis,k,descriptor);else delete globalThis[k];
 }});
 const emit=(target,type,fields={})=>{const e=new Event(type,{cancelable:true});Object.assign(e,fields);target.dispatchEvent(e);return e;};
 const pointer=(type,id,code)=>{
  const button={dataset:{control:code},setPointerCapture(){}};
  const e=new Event(type,{cancelable:true});
  Object.defineProperties(e,{pointerId:{value:id},target:{value:{closest:()=>button}}});
  root.dispatchEvent(e);return e;
 };
 return {controls,doc,win,emit,pointer,polls:()=>polls,active:value=>{active=value;},pads:value=>{pads=value;},deny:value=>{denied=value;},focus(value){focused=value;emit(win,value?'focus':'blur');}};
}
function pad({id='controller-a',index=0,buttons=[],axes=[0,0]}={}){
 return {id,index,connected:true,axes,buttons:Array.from({length:16},(_,i)=>({pressed:buttons.includes(i)}))};
}
test('closed input gate neither polls gamepads nor dispatches movement or actions; held action rearms only after release',t=>{
 const f=fixture(t);f.pads([pad()]);assert.deepEqual(f.controls.sample(),neutral);
 f.active(false);f.pads([pad({buttons:[0,5,10],axes:[.8,-.9]})]);const before=f.polls();
 assert.deepEqual(f.controls.sample(),neutral);assert.equal(f.polls(),before);
 f.active(true);assert.deepEqual(f.controls.sample(),{x:.8,z:-.9,run:true,guard:true,act:null});
 f.pads([pad()]);assert.deepEqual(f.controls.sample(),neutral);
 f.pads([pad({buttons:[0]})]);assert.equal(f.controls.sample().act,'punch');assert.equal(f.controls.sample().act,null);
});
test('an input gate transition clears queued keyboard and pointer actions and digital holds',t=>{
 const f=fixture(t);f.emit(f.win,'keydown',{code:'KeyW'});f.emit(f.win,'keydown',{code:'KeyJ'});f.pointer('pointerdown',9,'KeyK');
 f.active(false);assert.deepEqual(f.controls.sample(),neutral);
 f.active(true);assert.deepEqual(f.controls.sample(),neutral);
 f.emit(f.win,'keyup',{code:'KeyW'});f.emit(f.win,'keyup',{code:'KeyJ'});f.pointer('pointerup',9,'KeyK');
 f.emit(f.win,'keydown',{code:'KeyJ'});assert.equal(f.controls.sample().act,'punch');assert.equal(f.controls.sample().act,null);
});
test('hidden or unfocused document rejects gamepad and keyboard until focus is restored',t=>{
 const f=fixture(t);f.pads([pad()]);f.controls.sample();
 f.doc.hidden=true;f.emit(f.doc,'visibilitychange');f.pads([pad({buttons:[1],axes:[1,1]})]);
 assert.deepEqual(f.controls.sample(),neutral);f.emit(f.win,'keydown',{code:'KeyJ'});
 f.doc.hidden=false;f.emit(f.doc,'visibilitychange');f.focus(false);
 assert.deepEqual(f.controls.sample(),neutral);f.emit(f.win,'keydown',{code:'KeyK'});
 f.focus(true);assert.equal(f.controls.sample().act,null);f.pads([pad()]);assert.deepEqual(f.controls.sample(),neutral);
 f.pads([pad({buttons:[1]})]);assert.equal(f.controls.sample().act,'kick');
});
test('each touch pointer owns one press until release or cancellation; independent fingers remain independent',t=>{
 const f=fixture(t);f.pointer('pointerdown',1,'KeyJ');f.pointer('pointerdown',1,'KeyJ');f.pointer('pointerdown',2,'KeyK');
 assert.equal(f.controls.sample().act,'punch');assert.equal(f.controls.sample().act,'kick');assert.equal(f.controls.sample().act,null);
 f.pointer('pointercancel',1,'KeyJ');f.pointer('pointerdown',1,'KeyJ');assert.equal(f.controls.sample().act,'punch');
 f.pointer('pointerdown',3,'KeyW');assert.equal(f.controls.sample().z,-1);f.pointer('lostpointercapture',3,'KeyW');assert.deepEqual(f.controls.sample(),neutral);
});
test('a replacement gamepad in the same slot cannot emit an inherited held action',t=>{
 const f=fixture(t);f.pads([pad()]);f.controls.sample();
 f.pads([pad({id:'controller-b',buttons:[0]})]);assert.deepEqual(f.controls.sample(),neutral);
 f.pads([pad({id:'controller-b'})]);assert.deepEqual(f.controls.sample(),neutral);
 f.pads([pad({id:'controller-b',buttons:[0]})]);assert.equal(f.controls.sample().act,'punch');
});
test('ordinary active keyboard, touch, and gamepad actions preserve press order and movement',t=>{
 const f=fixture(t);f.pads([pad()]);f.controls.sample();
 f.emit(f.win,'keydown',{code:'KeyD'});f.emit(f.win,'keydown',{code:'KeyJ'});f.emit(f.win,'keydown',{code:'KeyJ',repeat:true});
 f.pointer('pointerdown',1,'KeyK');f.pads([pad({buttons:[2]})]);
 for(const [i,act] of ['punch','kick','grapple'].entries())assert.deepEqual(f.controls.sample(),{x:1,z:0,run:false,guard:false,act,pressId:i+1});
 assert.equal(f.controls.sample().act,null);f.emit(f.win,'keyup',{code:'KeyD'});assert.deepEqual(f.controls.sample(),neutral);
});
test('disconnect and reconnect of the same model between polls requires a new action edge',t=>{
 const f=fixture(t);const original=pad();f.pads([original]);f.controls.sample();
 f.emit(f.win,'gamepaddisconnected',{gamepad:original});f.pads([pad({buttons:[0]})]);
 assert.deepEqual(f.controls.sample(),neutral);f.pads([pad()]);assert.deepEqual(f.controls.sample(),neutral);
 f.pads([pad({buttons:[0]})]);assert.equal(f.controls.sample().act,'punch');
});
test('disposed input cannot poll or generate new commands',t=>{
 const f=fixture(t);f.pads([pad()]);f.controls.sample();f.controls.dispose();const before=f.polls();
 f.pads([pad({buttons:[0],axes:[1,1]})]);assert.deepEqual(f.controls.sample(),neutral);assert.equal(f.polls(),before);
});
test('a browser gamepad security restriction preserves keyboard play without bypassing the restriction',t=>{
 const f=fixture(t);f.pads([pad({axes:[1,1]})]);f.controls.sample();f.deny(true);
 f.emit(f.win,'keydown',{code:'KeyJ'});assert.equal(f.controls.sample().act,'punch');assert.deepEqual(f.controls.sample(),neutral);
 f.deny(false);f.pads([pad({buttons:[0]})]);assert.deepEqual(f.controls.sample(),neutral);
 f.pads([pad()]);f.controls.sample();f.pads([pad({buttons:[0]})]);assert.equal(f.controls.sample().act,'punch');
});

test('keyboard edge uses released controller modifiers before the next simulation sample',t=>{
 const f=fixture(t);f.pads([pad({buttons:[5,10],axes:[.8,-.9]})]);f.controls.sample();
 f.pads([pad()]);f.emit(f.win,'keydown',{code:'KeyJ'});
 assert.deepEqual(f.controls.sample(),{...neutral,act:'punch',pressId:1});
 assert.deepEqual(f.controls.sample(),neutral);
});
test('pointer edge captures new controller modifiers without consuming a controller attack',t=>{
 const f=fixture(t);f.pads([pad()]);f.controls.sample();
 f.pads([pad({buttons:[0,5,10],axes:[-.8,.9]})]);f.pointer('pointerdown',1,'KeyK');
 const aim={x:-.8,z:.9,run:true,guard:true};
 assert.deepEqual(f.controls.sample(),{...aim,act:'kick',pressId:1});
 assert.deepEqual(f.controls.sample(),{...aim,act:'punch',pressId:2});
 assert.deepEqual(f.controls.sample(),{...aim,act:null});
});
test('permission loss and missing pad do not leak stale modifiers into new physical edges',t=>{
 const f=fixture(t);f.pads([pad({buttons:[5,10],axes:[1,-1]})]);f.controls.sample();
 f.deny(true);f.emit(f.win,'keydown',{code:'KeyJ'});f.deny(false);
 f.pads([pad({buttons:[0]})]);
 assert.deepEqual(f.controls.sample(),{...neutral,act:'punch',pressId:1});
 assert.deepEqual(f.controls.sample(),neutral,'held pad action must rearm after permission loss');
 f.pads([pad({buttons:[5,10],axes:[1,-1]})]);f.controls.sample();
 f.pads([]);f.pointer('pointerdown',1,'KeyK');
 assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:2});
});
test('ten mixed physical edges retain independent modifiers and order before one drain',t=>{
 const f=fixture(t);f.pads([pad()]);f.controls.sample();const expected=[];
 for(let i=0;i<10;i++){
  const act=i%2?'kick':'action',code=i%2?'KeyK':'KeyE';
  const buttons=i%2?[5]:[10],axes=[i%2?-.8:.8,i%3?.5:-.5];
  f.pads([pad({buttons,axes})]);
  if(i%2){f.pointer('pointerdown',i,code);f.pointer('pointerup',i,code);}
  else{f.emit(f.win,'keydown',{code});f.emit(f.win,'keyup',{code});}
  expected.push({x:axes[0],z:axes[1],run:!Boolean(i%2),guard:Boolean(i%2),act,pressId:i+1});
 }
 f.pads([pad()]);assert.deepEqual(expected.map(()=>f.controls.sample()),expected);
 assert.deepEqual(f.controls.sample(),neutral);assert.equal(f.controls.dropped,0);
});

test('delayed connection for a different model in the selected slot cannot suppress fresh attacks',t=>{
 const f=fixture(t),old=pad({id:'controller-a'});f.pads([old]);f.controls.sample();
 f.pads([pad({id:'controller-b'})]);assert.deepEqual(f.controls.sample(),neutral);
 f.pads([pad({id:'controller-b',buttons:[0]})]);f.emit(f.win,'gamepadconnected',{gamepad:old});
 assert.deepEqual(f.controls.sample(),{...neutral,act:'punch',pressId:1});
 assert.deepEqual(f.controls.sample(),neutral);
 f.pads([pad({id:'controller-b'})]);assert.deepEqual(f.controls.sample(),neutral);
 f.pads([pad({id:'controller-b',buttons:[1]})]);f.emit(f.win,'gamepadconnected',{gamepad:old});
 assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:2});
 assert.deepEqual(f.controls.sample(),neutral);
});
test('delayed prior-model connection preserves ten ordered mixed keyboard/controller actions',t=>{
 const f=fixture(t),old=pad({id:'controller-a'});f.pads([old]);f.controls.sample();
 f.pads([pad({id:'controller-b'})]);f.controls.sample();
 for(let i=0;i<5;i++){
  f.emit(f.win,'keydown',{code:'KeyE'});f.emit(f.win,'keyup',{code:'KeyE'});
  f.pads([pad({id:'controller-b',buttons:[1]})]);f.emit(f.win,'gamepadconnected',{gamepad:old});
  assert.deepEqual(f.controls.sample(),{...neutral,act:'action',pressId:2*i+1});
  assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:2*i+2});
  f.pads([pad({id:'controller-b'})]);assert.deepEqual(f.controls.sample(),neutral);
 }
 assert.equal(f.controls.dropped,0);
});
test('same-model reconnect and actual selected-slot replacement still rearm held buttons',t=>{
 const f=fixture(t),old=pad({id:'controller-a'});f.pads([old]);f.controls.sample();
 let replacement=pad({id:'controller-a',buttons:[0]});f.pads([replacement]);f.emit(f.win,'gamepadconnected',{gamepad:replacement});
 assert.deepEqual(f.controls.sample(),neutral);
 f.pads([pad()]);assert.deepEqual(f.controls.sample(),neutral);
 replacement=pad({id:'controller-b',buttons:[0]});f.pads([replacement]);f.emit(f.win,'gamepadconnected',{gamepad:replacement});
 assert.deepEqual(f.controls.sample(),neutral);
 f.pads([pad({id:'controller-b'})]);assert.deepEqual(f.controls.sample(),neutral);
 f.pads([pad({id:'controller-b',buttons:[0]})]);assert.deepEqual(f.controls.sample(),{...neutral,act:'punch',pressId:1});
});
