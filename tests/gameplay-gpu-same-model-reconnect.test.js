// tests/gameplay-gpu-same-model-reconnect.test.js
// Model selected-slot connection observations using the actual GPU input adapter.
import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaControls} from '../src/gpu-arena-controls.js';
const neutral={x:0,z:0,run:false,guard:false,act:null};
const pad=(pressed=[],missing=[])=>({index:0,id:'same-model',connected:true,axes:[0,0],buttons:Array.from({length:16},(_,i)=>missing.includes(i)?undefined:{pressed:pressed.includes(i)})});
function fixture(t){
 const saved=Object.fromEntries(['window','document','navigator'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const win=new EventTarget(),doc=Object.assign(new EventTarget(),{hidden:false,hasFocus:()=>true}),root=new EventTarget();
 let selected=pad(),active=true;
 for(const [k,value] of Object.entries({window:win,document:doc,navigator:{getGamepads:()=>[selected]}}))Object.defineProperty(globalThis,k,{configurable:true,value});
 const controls=arenaControls(root,()=>active);
 t.after(()=>{controls.dispose();for(const [k,d] of Object.entries(saved))if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];});
 const emit=(type,fields)=>win.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),fields));
 const select=value=>{selected=value;};
 const connect=value=>{select(value);emit('gamepadconnected',{gamepad:value});};
 const key=code=>{emit('keydown',{code});emit('keyup',{code});};
 return {controls,select,connect,key,active:value=>{active=value;},emit};
}
test('same-model connect observes neutral before the first post-connect kick',t=>{
 const f=fixture(t);assert.deepEqual(f.controls.sample(),neutral);
 f.connect(pad());f.select(pad([1]));
 assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:1});
 assert.deepEqual(f.controls.sample(),neutral);
});
test('ten mixed keyboard Action and controller Kick edges survive observed neutral same-model reconnects',t=>{
 const f=fixture(t);f.controls.sample();const actual=[];
 for(let i=0;i<5;i++){
  f.select(pad());f.key('KeyE');f.connect(pad());f.select(pad([1]));
  actual.push(f.controls.sample(),f.controls.sample());
  assert.deepEqual(f.controls.sample(),neutral);
 }
 assert.deepEqual(actual,Array.from({length:10},(_,i)=>({...neutral,act:i%2?'kick':'action',pressId:i+1})));
 assert.equal(f.controls.dropped,0);
});
test('same-model connection with a held kick never inherits a press but explicit release rearms it',t=>{
 const f=fixture(t);f.controls.sample();f.connect(pad([1]));
 assert.deepEqual(f.controls.sample(),neutral);assert.deepEqual(f.controls.sample(),neutral);
 f.select(pad());assert.deepEqual(f.controls.sample(),neutral);
 f.select(pad([1]));assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:1});
});
test('unknown kick on same-model connection needs an explicit release',t=>{
 const f=fixture(t);f.controls.sample();f.connect(pad([], [1]));f.select(pad([1]));
 assert.deepEqual(f.controls.sample(),neutral);
 f.select(pad());f.controls.sample();f.select(pad([1]));
 assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:1});
});
test('closed gate never admits a reconnect observation or a pre-gate keyboard edge',t=>{
 const f=fixture(t);f.controls.sample();f.key('KeyE');f.active(false);f.connect(pad());
 f.select(pad([1]));f.active(true);assert.deepEqual(f.controls.sample(),neutral);
 f.select(pad());f.controls.sample();f.select(pad([1]));
 assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:2});
});
