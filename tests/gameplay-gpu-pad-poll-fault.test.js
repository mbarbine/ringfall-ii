// tests/gameplay-gpu-pad-poll-fault.test.js
// Optional-device API failure must not interrupt keyboard/touch capture or drain.
import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaControls} from '../src/gpu-arena-controls.js';
const neutral={x:0,z:0,run:false,guard:false,act:null};
// Synchronous event adapter makes a thrown listener observable without Node's
// asynchronous uncaught-exception dispatch. No browser or physical pad claim.
class Target {
  listeners=new Map();
  addEventListener(type,fn){const list=this.listeners.get(type)??[];list.push(fn);this.listeners.set(type,list);}
  emit(type,fields={}){const event={type,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},...fields};for(const fn of this.listeners.get(type)??[])fn(event);return event;}
}
const pad=(buttons=[],axes=[0,0])=>({id:'A',index:0,connected:true,axes,buttons:Array.from({length:16},(_,i)=>({pressed:buttons.includes(i)}))});
function fixture(t){
 const saved=new Map(['window','document','navigator'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const win=new Target(),doc=new Target(),root=new Target();doc.hidden=false;doc.hasFocus=()=>true;
 let pads=[],failure=null;
 const nav={getGamepads(){if(failure)throw failure;return pads;}};
 for(const [k,value] of Object.entries({window:win,document:doc,navigator:nav}))Object.defineProperty(globalThis,k,{configurable:true,value});
 const controls=arenaControls(root,()=>true);
 t.after(()=>{controls.dispose();for(const [k,d] of saved)if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];});
 return {controls,pads(value){pads=value;},fail(value){failure=value;},key(code){win.emit('keydown',{code});win.emit('keyup',{code});},touch(code,id){const button={dataset:{control:code},setPointerCapture(){}};root.emit('pointerdown',{pointerId:id,target:{closest:()=>button}});root.emit('pointerup',{pointerId:id});},win};
}
const errors=[['InvalidStateError',()=>new DOMException('device unavailable','InvalidStateError')],['TypeError',()=>new TypeError('device API failed')],['Error',()=>new Error('device service failed')],['SecurityError',()=>new DOMException('permission denied','SecurityError')]];
for(const [name,error] of errors){
 test(`${name}: failed optional poll cannot stop an already queued action or ten fresh mixed edges`,t=>{
  const f=fixture(t);f.pads([pad([5,10],[.8,-.8])]);f.controls.sample();
  f.pads([pad()]);f.key('KeyE');f.fail(error());
  assert.deepEqual(f.controls.sample(),{...neutral,act:'action',pressId:1});
  for(let i=0;i<10;i++)if(i%2)f.touch('KeyK',i);else f.key('KeyE');
  for(let i=0;i<10;i++)assert.deepEqual(f.controls.sample(),{...neutral,act:i%2?'kick':'action',pressId:i+2});
  assert.deepEqual(f.controls.sample(),neutral);assert.equal(f.controls.dropped,0);
 });
 test(`${name}: recovery rearms held pad buttons instead of producing phantom attacks`,t=>{
  const f=fixture(t);f.pads([pad()]);f.controls.sample();f.fail(error());
  assert.deepEqual(f.controls.sample(),neutral);f.fail(null);f.pads([pad([0])]);
  assert.deepEqual(f.controls.sample(),neutral);f.pads([pad()]);assert.deepEqual(f.controls.sample(),neutral);
  f.pads([pad([0])]);assert.deepEqual(f.controls.sample(),{...neutral,act:'punch',pressId:1});assert.deepEqual(f.controls.sample(),neutral);
 });
}
