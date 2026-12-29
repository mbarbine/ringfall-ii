// tests/gameplay-gpu-touch-end.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaControls} from '../src/gpu-arena-controls.js';
const neutral={x:0,z:0,run:false,guard:false,act:null};
function fixture(t){
 const saved=Object.fromEntries(['window','document','navigator'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const win=new EventTarget(),doc=new EventTarget(),root=new EventTarget();
 doc.hidden=false;doc.hasFocus=()=>true;root.contains=()=>true;
 for(const [k,value] of Object.entries({window:win,document:doc,navigator:{getGamepads:()=>[]}}))Object.defineProperty(globalThis,k,{configurable:true,value});
 const controls=arenaControls(root,()=>true);
 t.after(()=>{controls.dispose();for(const [k,d] of Object.entries(saved))if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];});
 function down(code,id,kind='touch'){
  const event=new Event('pointerdown',{cancelable:true});Object.assign(event,{pointerId:id,pointerType:kind,button:0,buttons:1});
  Object.defineProperty(event,'target',{value:{closest:()=>({dataset:{control:code},setPointerCapture(){}})}});root.dispatchEvent(event);
 }
 function end(type,touches){const event=new Event(type,{cancelable:true});Object.assign(event,{touches});win.dispatchEvent(event);assert.equal(event.defaultPrevented,false);}
 function key(code){const event=new Event('keydown',{cancelable:true});Object.assign(event,{code});win.dispatchEvent(event);}
 return {controls,down,end,key};
}
for(const type of ['touchend','touchcancel'])test(`${type}: final touch release neutralizes stale movement without clearing keyboard`,t=>{
 const {controls,down,end,key}=fixture(t);key('KeyD');down('KeyW',1);down('KeyI',2);down('ShiftLeft',3);
 assert.deepEqual(controls.sample(),{...neutral,x:1/Math.hypot(1,1),z:-1/Math.hypot(1,1),guard:true,run:true});
 end(type,[]);assert.deepEqual(controls.sample(),{...neutral,x:1});
});
test('partial touch release preserves other touch owners; terminal release retains ordered combat edges and mouse guard',t=>{
 const {controls,down,end}=fixture(t);down('KeyW',1);down('KeyI',2,'mouse');
 end('touchend',[{}]);assert.deepEqual(controls.sample(),{...neutral,z:-1,guard:true});
 down('KeyE',3);down('KeyK',4);end('touchend',[]);
 assert.deepEqual(controls.sample(),{...neutral,z:-1,guard:true,act:'action',pressId:1});
 assert.deepEqual(controls.sample(),{...neutral,z:-1,guard:true,act:'kick',pressId:2});
 assert.deepEqual(controls.sample(),{...neutral,guard:true});assert.equal(controls.dropped,0);
});
