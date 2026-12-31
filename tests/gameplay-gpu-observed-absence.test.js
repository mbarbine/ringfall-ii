// tests/gameplay-gpu-observed-absence.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaControls} from '../src/gpu-arena-controls.js';

const neutral={x:0,z:0,run:false,guard:false,act:null};
const pad=(id,index,pressed=[])=>({id,index,connected:true,axes:[0,0],buttons:Array.from({length:16},(_,i)=>({pressed:pressed.includes(i)}))});
function fixture(t){
 const saved=Object.fromEntries(['window','document','navigator'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const win=new EventTarget(),doc=Object.assign(new EventTarget(),{hidden:false,hasFocus:()=>true}),root=new EventTarget();
 let pads=[],fault=false;
 for(const [k,value] of Object.entries({window:win,document:doc,navigator:{getGamepads(){if(fault)throw new Error('optional device query failed');return pads;}}}))Object.defineProperty(globalThis,k,{configurable:true,value});
 const controls=arenaControls(root,()=>true);
 t.after(()=>{controls.dispose();for(const [k,d] of Object.entries(saved))if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];});
 const emit=(type,fields)=>win.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),fields));
 return {controls,pads:value=>{pads=value;},fault:value=>{fault=value;},emit,key:code=>{emit('keydown',{code});emit('keyup',{code});}};
}
const selected=(buttons=[])=>pad('selected',0,buttons);
const other=pad('other',1);
for(const event of ['gamepadconnected','gamepaddisconnected']){
 test(`${event}: observed empty device snapshot retires selection without losing a queued keyboard action`,t=>{
  const f=fixture(t);f.pads([selected()]);assert.deepEqual(f.controls.sample(),neutral);
  f.key('KeyE');f.pads([]);f.emit(event,{gamepad:other});f.pads([selected([1])]);
  assert.deepEqual(f.controls.sample(),{...neutral,act:'action',pressId:1});
  assert.deepEqual(f.controls.sample(),neutral,'held kick on an unobserved return is not a new press');
  f.pads([selected()]);assert.deepEqual(f.controls.sample(),neutral);
  f.pads([selected([1])]);assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:2});
  assert.deepEqual(f.controls.sample(),neutral);assert.equal(f.controls.dropped,0);
 });
 test(`${event}: failed unrelated auxiliary query is not an observed absence`,t=>{
  const f=fixture(t);f.pads([selected()]);assert.deepEqual(f.controls.sample(),neutral);
  f.key('KeyE');f.fault(true);f.emit(event,{gamepad:other});f.fault(false);f.pads([selected([1])]);
  assert.deepEqual(f.controls.sample(),{...neutral,act:'action',pressId:1});
  assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:2});
  assert.deepEqual(f.controls.sample(),neutral);
 });
}
test('ten admitted Action/Kick edges remain ordered across five observed empty snapshots',t=>{
 const f=fixture(t),got=[];f.pads([selected()]);f.controls.sample();
 for(let i=0;i<5;i++){
  f.pads([selected()]);f.key('KeyE');f.pads([]);
  f.emit(i%2?'gamepadconnected':'gamepaddisconnected',{gamepad:other});
  f.pads([selected([1])]);got.push(f.controls.sample());
  assert.deepEqual(f.controls.sample(),neutral);
  f.pads([selected()]);assert.deepEqual(f.controls.sample(),neutral);
  f.pads([selected([1])]);got.push(f.controls.sample());
  assert.deepEqual(f.controls.sample(),neutral);
 }
 assert.deepEqual(got,Array.from({length:10},(_,i)=>({...neutral,act:i%2?'kick':'action',pressId:i+1})));
 assert.equal(f.controls.dropped,0);
});
