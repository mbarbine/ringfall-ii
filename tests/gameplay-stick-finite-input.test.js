// tests/gameplay-stick-finite-input.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {bindStick} from '../src/thumbstick.js';

function fixture(run){
 const saved=new Map(['window','document'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const win=new EventTarget(),doc=new EventTarget(),pad=new EventTarget();
 let bounds={left:0,top:0,width:100,height:100},captured=null;
 const samples=[],flicks=[];
 Object.assign(pad,{style:{setProperty(){},removeProperty(){}},classList:{add(){},remove(){},toggle(){}},
  getBoundingClientRect:()=>bounds,setPointerCapture:id=>{captured=id;},hasPointerCapture:id=>captured===id,
  releasePointerCapture:()=>{captured=null;},contains:x=>x===pad});
 try{
  Object.defineProperties(globalThis,{window:{configurable:true,value:win},document:{configurable:true,value:doc}});
  let binding;
  binding=bindStick(pad,()=>true,()=>samples.push({...binding.stick}),flick=>flicks.push(flick));
  function fire(type,x=99,y=50,id=7){
   const e=new Event(type,{cancelable:true});
   for(const [k,v] of Object.entries({pointerId:id,pointerType:'touch',clientX:x,clientY:y,button:0,buttons:type==='pointerup'?0:1}))Object.defineProperty(e,k,{value:v});
   (type==='pointerdown'?pad:win).dispatchEvent(e);
  }
  const neutral=()=>{assert.deepEqual(binding.stick,{x:0,z:0,run:false});assert.equal(captured,null);assert.equal(flicks.filter(Boolean).length,0);assert.ok(samples.every(s=>Number.isFinite(s.x)&&Number.isFinite(s.z)));};
  return run({fire,neutral,bounds:v=>{bounds={...bounds,...v};},binding,samples});
 }finally{for(const [k,d] of saved)if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}
}
for(const bad of [NaN,Infinity,Number.MAX_VALUE])test(`invalid steering sample ${bad} cannot reach aim consumers or retain capture`,()=>fixture(f=>{
 f.fire('pointerdown');assert.equal(f.binding.stick.run,true);
 f.fire('pointermove',bad);f.neutral();f.fire('pointerup');f.neutral();
 f.fire('pointerdown',10,50,8);assert.ok(f.binding.stick.x<0);
}));
for(const bounds of [{width:Infinity},{width:-1},{left:NaN},{height:Number.MIN_VALUE}])test(`invalid pad geometry ${JSON.stringify(bounds)} cannot acquire steering`,()=>fixture(f=>{
 f.bounds(bounds);f.fire('pointerdown');f.neutral();assert.equal(f.samples.length,0);
}));
test('invalid initiating coordinates do not acquire a pointer',()=>fixture(f=>{
 f.fire('pointerdown',99,NaN);f.neutral();assert.equal(f.samples.length,0);
}));
test('finite out-of-pad coordinates still saturate movement at full speed',()=>fixture(f=>{
 f.fire('pointerdown');f.fire('pointermove',-500,50);assert.equal(f.binding.stick.x,-1);assert.equal(f.binding.stick.run,true);
}));
