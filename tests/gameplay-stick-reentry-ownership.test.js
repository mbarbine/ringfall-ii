// tests/gameplay-stick-reentry-ownership.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {bindStick} from '../src/thumbstick.js';

function fixture(run){
 const saved=new Map(['window','document'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const win=new EventTarget(),doc=new EventTarget(),pad=new EventTarget();
 let captured=null;const flicks=[];
 Object.assign(pad,{style:{setProperty(){},removeProperty(){}},classList:{add(){},remove(){},toggle(){}},
  getBoundingClientRect:()=>({left:0,top:0,width:100,height:100}),setPointerCapture:id=>{captured=id;},
  hasPointerCapture:id=>captured===id,releasePointerCapture:()=>{captured=null;},contains:x=>x===pad});
 try{
  Object.defineProperties(globalThis,{window:{configurable:true,value:win},document:{configurable:true,value:doc}});
  const binding=bindStick(pad,()=>true,()=>{},f=>flicks.push(f));
  function fire(type,{id=7,kind='mouse',button=0,buttons=1,x=99,onPad=false}={}){
   const e=new Event(type,{cancelable:true});
   for(const [k,v] of Object.entries({pointerId:id,pointerType:kind,button,buttons,clientX:x,clientY:50}))Object.defineProperty(e,k,{value:v});
   win.dispatchEvent(e);if(onPad)pad.dispatchEvent(e);return e;
  }
  const down=(opts={})=>fire('pointerdown',{...opts,onPad:true});
  const idle=()=>{assert.deepEqual(binding.stick,{x:0,z:0,run:false});assert.equal(captured,null);assert.equal(flicks.at(-1),null);};
  return run({fire,down,idle,binding,flicks});
 }finally{for(const [k,d] of saved)if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}
}
for(const [kind,button,buttons] of [['mouse',2,2],['mouse',1,4],['pen',2,2],['pen',5,32]])test(`${kind}: new non-primary press retires a missed primary release`,()=>fixture(f=>{
 assert.equal(f.down({kind}).defaultPrevented,true);assert.ok(f.binding.stick.x>0);
 assert.equal(f.down({kind,button,buttons}).defaultPrevented,false);f.idle();
 assert.equal(f.down({kind,x:1}).defaultPrevented,true);assert.ok(f.binding.stick.x<0);
}));
test('a non-primary press from another pointer does not retire steering',()=>fixture(f=>{
 f.down();const before={...f.binding.stick};f.down({id:8,kind:'pen',button:2,buttons:2});assert.deepEqual(f.binding.stick,before);
}));
test('a held primary with a secondary chord remains live until explicit primary release',()=>fixture(f=>{
 f.down();f.fire('pointermove',{button:2,buttons:3,x:1});assert.ok(f.binding.stick.x<0);
 f.fire('pointermove',{button:0,buttons:2});f.idle();
}));
test('a new non-primary pointer lifetime cannot turn a missed touch release into a flick',()=>fixture(f=>{
 f.down({kind:'touch'});assert.ok(f.binding.stick.x>0);f.down({kind:'mouse',button:2,buttons:2});f.idle();
}));
