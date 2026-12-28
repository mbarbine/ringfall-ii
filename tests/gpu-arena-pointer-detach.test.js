// tests/gpu-arena-pointer-detach.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaControls} from '../src/gpu-arena-controls.js';
const neutral={x:0,z:0,run:false,guard:false,act:null};
function fixture(t){
 const saved=Object.fromEntries(['window','document','navigator'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const win=new EventTarget(),doc=new EventTarget(),root=new EventTarget(),members=new Set();
 doc.hidden=false;doc.hasFocus=()=>true;root.contains=button=>members.has(button);
 for(const [k,value] of Object.entries({window:win,document:doc,navigator:{getGamepads:()=>[]}}))Object.defineProperty(globalThis,k,{configurable:true,value});
 const controls=arenaControls(root,()=>true);
 t.after(()=>{controls.dispose();for(const [k,d] of Object.entries(saved)){if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}});
 function button(code){const b={dataset:{control:code},isConnected:true,setPointerCapture(){}};members.add(b);return b;}
 function pointer(b,id,type='pointerdown'){const e=new Event(type,{cancelable:true});Object.assign(e,{pointerId:id,button:0,pointerType:'touch'});Object.defineProperty(e,'target',{value:{closest:()=>b}});root.dispatchEvent(e);return e;}
 function key(code,type='keydown'){const e=new Event(type,{cancelable:true});Object.assign(e,{code});win.dispatchEvent(e);return e;}
 function detach(b,disconnect=true){members.delete(b);if(disconnect)b.isConnected=false;}
 return {controls,button,pointer,key,detach};
}
for(const [label,disconnect] of [['removed',true],['reparented',false]]){
 test(`${label} movement owner cannot survive the next input sample`,t=>{
  const f=fixture(t),a=f.button('KeyW'),b=f.button('KeyD');f.pointer(a,1);f.pointer(b,2);
  assert.deepEqual(f.controls.sample(),{...neutral,x:1/Math.SQRT2,z:-1/Math.SQRT2});
  f.detach(a,disconnect);assert.deepEqual(f.controls.sample(),{...neutral,x:1});
  f.pointer(b,2,'pointerup');assert.deepEqual(f.controls.sample(),neutral);
 });
 test(`${label} Guard owner cannot modify a later keyboard attack before another sample`,t=>{
  const f=fixture(t),guard=f.button('KeyI');f.pointer(guard,1);assert.equal(f.controls.sample().guard,true);
  f.detach(guard,disconnect);f.key('KeyJ');
  assert.deepEqual(f.controls.sample(),{...neutral,act:'punch',pressId:1});
  assert.deepEqual(f.controls.sample(),neutral);
 });
}
test('removal does not erase an already accepted action; pointer identity can be reused by a new control',t=>{
 const f=fixture(t),action=f.button('KeyE'),kick=f.button('KeyK');f.pointer(action,7);f.detach(action);
 f.pointer(kick,7);assert.deepEqual(f.controls.sample(),{...neutral,act:'action',pressId:1});
 assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:2});assert.deepEqual(f.controls.sample(),neutral);
});
test('a detached target reached during dispatch cannot claim a new hold or press',t=>{
 const f=fixture(t),action=f.button('KeyE');f.detach(action);
 assert.equal(f.pointer(action,1).defaultPrevented,false);assert.deepEqual(f.controls.sample(),neutral);
 f.key('KeyK');assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:1});
});
test('valid touch Guard is captured with an accepted strike and survives unrelated owner removal',t=>{
 const f=fixture(t),guard=f.button('KeyI'),move=f.button('KeyW');f.pointer(guard,1);f.pointer(move,2);f.detach(move);
 f.key('KeyJ');assert.deepEqual(f.controls.sample(),{...neutral,guard:true,act:'punch',pressId:1});
 f.pointer(guard,1,'pointerup');assert.deepEqual(f.controls.sample(),neutral);
});
