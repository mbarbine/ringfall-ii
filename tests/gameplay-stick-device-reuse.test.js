// tests/gameplay-stick-device-reuse.test.js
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
  function fire(type,{id=7,kind='touch',button=0,buttons=1,x=99,onPad=false,stamp=10}={}){
   const e=new Event(type,{cancelable:true});
   for(const [k,v] of Object.entries({pointerId:id,pointerType:kind,button,buttons,clientX:x,clientY:50,timeStamp:stamp}))Object.defineProperty(e,k,{value:v});
   win.dispatchEvent(e);if(onPad)pad.dispatchEvent(e);return e;
  }
  const down=(opts={})=>fire('pointerdown',{...opts,onPad:true});
  const idle=()=>{assert.deepEqual(binding.stick,{x:0,z:0,run:false});assert.equal(captured,null);assert.equal(flicks.filter(Boolean).length,0);};
  return run({fire,down,idle,binding,flicks});
 }finally{for(const [k,d] of saved)if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}
}
for(const type of ['pointerover','pointermove'])test(`${type}: explicit reused ID from another device cannot steer the previous lifetime`,()=>fixture(f=>{
 f.down();assert.ok(f.binding.stick.x>0);
 f.fire(type,{kind:'mouse',buttons:1,x:1,stamp:30});f.idle();
 assert.equal(f.down({kind:'mouse',x:1,stamp:40}).defaultPrevented,true);assert.ok(f.binding.stick.x<0);
}));
test('a different device reusing the ID with a chord retires the stale owner before modifiers are read',()=>fixture(f=>{
 f.down();assert.equal(f.down({kind:'pen',button:2,buttons:3,stamp:30}).defaultPrevented,false);f.idle();
}));
test('a mismatched device release cannot reserve a touch flick',()=>fixture(f=>{
 f.down();f.fire('pointerup',{kind:'mouse',buttons:0,stamp:40});f.idle();
}));
test('an unspecified type is not proof of a different lifetime',()=>fixture(f=>{
 f.down();const before={...f.binding.stick};f.fire('pointerover',{kind:'',stamp:30});assert.deepEqual(f.binding.stick,before);
 f.fire('pointerup',{kind:'',buttons:0,stamp:40});assert.equal(f.flicks.filter(Boolean).length,1);
}));
test('a different device with an independent pointer ID does not retire steering',()=>fixture(f=>{
 f.down();const before={...f.binding.stick};f.fire('pointermove',{id:8,kind:'mouse',x:1,stamp:30});assert.deepEqual(f.binding.stick,before);
 f.fire('pointerup',{buttons:0,stamp:40});assert.equal(f.flicks.filter(Boolean).length,1);
}));
