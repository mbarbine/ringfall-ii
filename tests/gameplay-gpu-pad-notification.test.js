// tests/gameplay-gpu-pad-notification.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaControls} from '../src/gpu-arena-controls.js';
const neutral={x:0,z:0,run:false,guard:false,act:null};
function fixture(t){
 const prior=Object.fromEntries(['window','document','navigator'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const win=new EventTarget(),doc=new EventTarget(),root=new EventTarget();
 doc.hidden=false;doc.hasFocus=()=>true;
 let pad=null,fault=null;
 const nav={getGamepads(){if(fault)throw fault;return pad?[pad]:[];}};
 for(const [k,value] of Object.entries({window:win,document:doc,navigator:nav}))Object.defineProperty(globalThis,k,{configurable:true,value});
 const controls=arenaControls(root,()=>true);
 t.after(()=>{controls.dispose();for(const [k,d] of Object.entries(prior)){if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}});
 const emit=(type,fields)=>{const e=new Event(type,{cancelable:true});Object.assign(e,fields);win.dispatchEvent(e);};
 const model=(id,buttons=[],index=0)=>({id,index,connected:true,axes:[0,0],buttons:Array.from({length:16},(_,i)=>({pressed:buttons.includes(i)}))});
 const select=(id,buttons=[])=>{pad=model(id,buttons);};
 const notice=(id,error=new Error('temporary device query failure'),index=0)=>{fault=error;try{emit('gamepadconnected',{gamepad:model(id,[],index)});}finally{fault=null;}};
 const key=code=>{emit('keydown',{code});emit('keyup',{code});};
 return {controls,select,notice,key};
}
test('a delayed different-model notification with failed query must not erase a known neutral selected baseline',t=>{
 const f=fixture(t);f.select('replacement');assert.deepEqual(f.controls.sample(),neutral);
 f.select('replacement',[1]);f.notice('retired');
 assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:1});assert.deepEqual(f.controls.sample(),neutral);
});
test('ten ordered keyboard and controller edges survive unrelated transient connection-query failures',t=>{
 const f=fixture(t);f.select('replacement');f.controls.sample();
 for(let i=0;i<5;i++){
  f.key('KeyE');f.select('replacement',[1]);f.notice('retired');
  assert.deepEqual(f.controls.sample(),{...neutral,act:'action',pressId:2*i+1});
  assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:2*i+2});
  f.select('replacement');assert.deepEqual(f.controls.sample(),neutral);
 }
 assert.equal(f.controls.dropped,0);
});
test('matching-model connection with failed query conservatively rearms the controller',t=>{
 const f=fixture(t);f.select('replacement');f.controls.sample();
 f.select('replacement',[1]);f.notice('replacement');assert.deepEqual(f.controls.sample(),neutral);
 f.select('replacement');f.controls.sample();f.select('replacement',[1]);assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:1});
});
test('security restriction during notification still ends the observed selection',t=>{
 const f=fixture(t);f.select('replacement');f.controls.sample();
 f.select('replacement',[1]);f.notice('retired',new DOMException('permission denied','SecurityError'));assert.deepEqual(f.controls.sample(),neutral);
 f.select('replacement');f.controls.sample();f.select('replacement',[1]);assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:1});
});
test('unrelated slot notification with failed query preserves held edge deduplication',t=>{
 const f=fixture(t);f.select('replacement');f.controls.sample();f.select('replacement',[1]);
 assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:1});f.notice('other',undefined,1);
 assert.deepEqual(f.controls.sample(),neutral);f.select('replacement');f.controls.sample();f.select('replacement',[1]);
 assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:2});
});
