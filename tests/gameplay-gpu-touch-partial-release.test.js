// tests/gameplay-gpu-touch-partial-release.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaControls} from '../src/gpu-arena-controls.js';
const neutral={x:0,z:0,run:false,guard:false,act:null};
function fixture(t){
 const saved=Object.fromEntries(['window','document','navigator'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const win=new EventTarget(),doc=new EventTarget(),root=new EventTarget(),members=new Set();
 doc.hidden=false;doc.hasFocus=()=>true;root.contains=b=>members.has(b);
 for(const [k,value] of Object.entries({window:win,document:doc,navigator:{getGamepads:()=>[]}}))Object.defineProperty(globalThis,k,{configurable:true,value});
 const controls=arenaControls(root,()=>true);
 t.after(()=>{controls.dispose();for(const [k,d] of Object.entries(saved)){if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}});
 const button=code=>{const b={dataset:{control:code},setPointerCapture(){}};b.closest=()=>b;members.add(b);return b;};
 const event=(target,type,fields)=>{const e=new Event(type,{cancelable:true});Object.assign(e,fields);target.dispatchEvent(e);};
 const pointer=(b,id,type='pointerdown',pointerType='touch')=>{const e=new Event(type,{cancelable:true});Object.assign(e,{pointerId:id,button:0,pointerType});Object.defineProperty(e,'target',{value:b});root.dispatchEvent(e);};
 const key=code=>{event(win,'keydown',{code});event(win,'keyup',{code});};
 const release=(changed,touches,type='touchend')=>event(win,type,{changedTouches:changed,touches});
 return {controls,button,pointer,key,release};
}
const touch=(target,identifier)=>({target,identifier});
test('missing pointerup on movement button retires only the completed touch target',t=>{
 const f=fixture(t),forward=f.button('KeyW'),right=f.button('KeyD');
 f.pointer(forward,100);f.pointer(right,101);assert.deepEqual(f.controls.sample(),{...neutral,x:1/Math.SQRT2,z:-1/Math.SQRT2});
 f.release([touch(forward,7)],[touch(right,8)]);
 assert.deepEqual(f.controls.sample(),{...neutral,x:1});
 f.pointer(right,101,'pointerup');assert.deepEqual(f.controls.sample(),neutral);
});
test('partial touchcancel removes stale Guard before the next keyboard attack, preserving Run',t=>{
 const f=fixture(t),guard=f.button('KeyI'),run=f.button('ShiftLeft');
 f.pointer(guard,20);f.pointer(run,21);assert.deepEqual(f.controls.sample(),{...neutral,guard:true,run:true});
 f.release([touch(guard,3)],[touch(run,4)],'touchcancel');f.key('KeyE');
 assert.deepEqual(f.controls.sample(),{...neutral,run:true,act:'action',pressId:1});
 f.release([touch(run,4)],[]);assert.deepEqual(f.controls.sample(),neutral);
});
test('remaining touch on the same button is ambiguous; retain hold until last contact ends',t=>{
 const f=fixture(t),guard=f.button('KeyI'),right=f.button('KeyD');
 f.pointer(guard,11);f.pointer(guard,12);f.pointer(right,13);
 f.release([touch(guard,4)],[touch(guard,5),touch(right,6)]);
 assert.deepEqual(f.controls.sample(),{...neutral,x:1,guard:true});
 f.release([touch(guard,5)],[touch(right,6)]);
 assert.deepEqual(f.controls.sample(),{...neutral,x:1});
});
test('incomplete active-touch target evidence cannot revoke an existing owner',t=>{
 const f=fixture(t),guard=f.button('KeyI');f.pointer(guard,11);
 f.release([touch(guard,4)],[{identifier:5}]);assert.deepEqual(f.controls.sample(),{...neutral,guard:true});
 f.release([],[]);assert.deepEqual(f.controls.sample(),neutral);
});
test('partial compatibility release cannot revoke mouse ownership or erase an already captured edge',t=>{
 const f=fixture(t),action=f.button('KeyE'),right=f.button('KeyD'),guard=f.button('KeyI');
 f.pointer(right,21,'pointerdown','mouse');f.pointer(guard,22);f.pointer(action,23);
 f.release([touch(action,4)],[touch(guard,5)]);
 assert.deepEqual(f.controls.sample(),{...neutral,x:1,guard:true,act:'action',pressId:1});
 f.release([touch(guard,5)],[]);assert.deepEqual(f.controls.sample(),{...neutral,x:1});
 f.pointer(right,21,'pointerup','mouse');assert.deepEqual(f.controls.sample(),neutral);
});
test('ten ordered Action/Kick captures stay free of stale modifiers after partial releases',t=>{
 const f=fixture(t),guard=f.button('KeyI'),right=f.button('KeyD');f.pointer(right,99);
 for(let i=0;i<5;i++){
  f.pointer(guard,10+i);f.release([touch(guard,i)],[touch(right,100)]);
  f.key('KeyE');f.key('KeyK');
 }
 for(let i=0;i<10;i++)assert.deepEqual(f.controls.sample(),{...neutral,x:1,act:i%2?'kick':'action',pressId:i+1});
 assert.deepEqual(f.controls.sample(),{...neutral,x:1});assert.equal(f.controls.dropped,0);
});
