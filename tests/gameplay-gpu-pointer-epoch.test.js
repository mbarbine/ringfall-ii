// tests/gameplay-gpu-pointer-epoch.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaControls} from '../src/gpu-arena-controls.js';
const neutral={x:0,z:0,run:false,guard:false,act:null};
function fixture(t){
 const saved=Object.fromEntries(['window','document','navigator'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const win=new EventTarget(),doc=new EventTarget(),root=new EventTarget();
 doc.hidden=false;doc.hasFocus=()=>true;
 for(const [k,value] of Object.entries({window:win,document:doc,navigator:{getGamepads:()=>[]}}))Object.defineProperty(globalThis,k,{configurable:true,value});
 const controls=arenaControls(root,()=>true);
 t.after(()=>{controls.dispose();for(const [k,d] of Object.entries(saved)){if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}});
 const captures=new Map();
 function button(code){const b={dataset:{control:code},setPointerCapture(id){captures.set(id,b);},hasPointerCapture(id){return captures.get(id)===b;}};return b;}
 function emit(target,type,b,id,fields={}){const e=new Event(type,{cancelable:true});Object.assign(e,{pointerId:id,button:0,buttons:1,pointerType:'touch',...fields});Object.defineProperty(e,'target',{value:{closest:()=>b}});target.dispatchEvent(e);return e;}
 function down(b,id,fields={}){emit(win,'pointerdown',b,id,fields);return emit(root,'pointerdown',b,id,fields);}
 function key(code){for(const type of ['keydown','keyup']){const e=new Event(type,{cancelable:true});Object.assign(e,{code});win.dispatchEvent(e);}}
 return {controls,button,down,key,emit,win,root,captures};
}
test('ten alternating action and kick captures survive reused pointer IDs with missing releases',t=>{
 const f=fixture(t),action=f.button('KeyE'),kick=f.button('KeyK');
 for(let i=0;i<10;i++)f.down(i%2?kick:action,7);
 assert.deepEqual(Array.from({length:10},()=>f.controls.sample()),Array.from({length:10},(_,i)=>({...neutral,act:i%2?'kick':'action',pressId:i+1})));
 assert.deepEqual(f.controls.sample(),neutral);assert.equal(f.controls.dropped,0);
});
test('a new primary down outside the arena releases only the stale continuous hold',t=>{
 const f=fixture(t),guard=f.button('KeyI'),move=f.button('KeyD');f.down(guard,1);f.down(move,2);
 f.emit(f.win,'pointerdown',null,1);f.key('KeyK');
 assert.deepEqual(f.controls.sample(),{...neutral,x:1,act:'kick',pressId:1});
 assert.deepEqual(f.controls.sample(),{...neutral,x:1});
});
test('delayed lost capture for an older owner cannot cancel a newly captured guard',t=>{
 const f=fixture(t),old=f.button('KeyW'),guard=f.button('KeyI');f.down(old,1);
 f.captures.delete(1);f.emit(f.win,'pointerup',old,1,{buttons:0});f.down(guard,1);
 f.emit(f.win,'lostpointercapture',old,1);f.emit(f.root,'lostpointercapture',old,1);
 f.key('KeyK');assert.deepEqual(f.controls.sample(),{...neutral,guard:true,act:'kick',pressId:1});
 f.captures.delete(1);f.emit(f.win,'lostpointercapture',guard,1);assert.deepEqual(f.controls.sample(),neutral);
});
test('a non-primary down cannot steal an active pointer and explicit cancel still clears it',t=>{
 const f=fixture(t),guard=f.button('KeyI'),kick=f.button('KeyK');f.down(guard,1);f.down(kick,1,{button:2,buttons:3});
 assert.deepEqual(f.controls.sample(),{...neutral,guard:true});
 f.emit(f.win,'pointercancel',guard,1,{buttons:0});assert.deepEqual(f.controls.sample(),neutral);
});
