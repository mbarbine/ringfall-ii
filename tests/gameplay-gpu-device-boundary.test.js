// tests/gameplay-gpu-device-boundary.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaControls} from '../src/gpu-arena-controls.js';

const neutral={x:0,z:0,run:false,guard:false,act:null};
function fixture(t){
 const saved=Object.fromEntries(['window','document','navigator'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const win=new EventTarget(),doc=new EventTarget(),root=new EventTarget();
 let active=true,pads=[];
 doc.hidden=false;doc.hasFocus=()=>true;
 for(const [k,value] of Object.entries({window:win,document:doc,navigator:{getGamepads:()=>pads}}))Object.defineProperty(globalThis,k,{configurable:true,value});
 const controls=arenaControls(root,()=>active);
 t.after(()=>{controls.dispose();for(const [k,d] of Object.entries(saved))if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];});
 const emit=(target,type,fields)=>{const e=new Event(type,{cancelable:true});Object.assign(e,fields);target.dispatchEvent(e);return e;};
 const key=(code)=>emit(win,'keydown',{code});
 const pointer=(code)=>{const e=new Event('pointerdown',{cancelable:true});Object.defineProperties(e,{pointerId:{value:1},target:{value:{closest:()=>({dataset:{control:code},setPointerCapture(){}})}}});root.dispatchEvent(e);return e;};
 return {controls,key,pointer,active:value=>{active=value;},pads:value=>{pads=value;},disconnect:gamepad=>emit(win,'gamepaddisconnected',{gamepad})};
}
const pad=(id,buttons=[],axes=[0,0],index=0)=>({id,index,connected:true,axes,buttons:Array.from({length:16},(_,i)=>({pressed:buttons.includes(i)}))});
for(const [label,edge] of [['keyboard',f=>f.key('KeyE')],['pointer',f=>f.pointer('KeyE')]])test(`observed controller replacement at ${label} edge rearms the returning pad`,t=>{
 const f=fixture(t);f.pads([pad('a')]);assert.deepEqual(f.controls.sample(),neutral);
 f.pads([pad('b',[5],[.8,0])]);edge(f);
 f.pads([pad('a',[0])]);
 assert.deepEqual(f.controls.sample(),{...neutral,x:.8,guard:true,act:'action',pressId:1});
 assert.deepEqual(f.controls.sample(),neutral,'returning held controller must not synthesize an attack');
 f.pads([pad('a')]);assert.deepEqual(f.controls.sample(),neutral);
 f.pads([pad('a',[0])]);assert.deepEqual(f.controls.sample(),{...neutral,act:'punch',pressId:2});
});
test('closed gate observed by disconnect invalidates digital queues and holds before reopening',t=>{
 const f=fixture(t);const a=pad('a');f.pads([a]);f.controls.sample();
 f.key('KeyW');f.key('KeyE');f.active(false);f.disconnect(a);f.pads([]);f.active(true);
 assert.deepEqual(f.controls.sample(),neutral);
 f.key('KeyK');assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:2});
});
test('same-controller modifier observation preserves subsequent legitimate pad attack',t=>{
 const f=fixture(t);f.pads([pad('a')]);f.controls.sample();
 f.pads([pad('a',[0,5])]);f.key('KeyE');
 assert.deepEqual(f.controls.sample(),{...neutral,guard:true,act:'action',pressId:1});
 assert.deepEqual(f.controls.sample(),{...neutral,guard:true,act:'punch',pressId:2});
 assert.deepEqual(f.controls.sample(),{...neutral,guard:true});
});
