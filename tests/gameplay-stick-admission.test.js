// tests/gameplay-stick-admission.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {bindStick} from '../src/thumbstick.js';

function fixture(run){
 const saved=new Map(['window','document'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const win=new EventTarget(),doc=new EventTarget(),pad=new EventTarget();
 let bounds={left:0,top:0,width:100,height:100},captured=null,captureError=null,attempts=0,aims=0;
 const flicks=[];
 Object.assign(pad,{style:{setProperty(){},removeProperty(){}},classList:{add(){},remove(){},toggle(){}},
  getBoundingClientRect:()=>bounds,setPointerCapture:id=>{attempts++;if(captureError)throw captureError;captured=id;},
  hasPointerCapture:id=>captured===id,releasePointerCapture:()=>{captured=null;},contains:x=>x===pad});
 try{
  Object.defineProperties(globalThis,{window:{configurable:true,value:win},document:{configurable:true,value:doc}});
  const binding=bindStick(pad,()=>true,()=>aims++,f=>flicks.push(f));
  function fire(type,{id=7,kind='touch',buttons=1,x=99,y=50}={}){
   const e=new Event(type,{cancelable:true});
   for(const [k,v] of Object.entries({pointerId:id,pointerType:kind,button:0,buttons,clientX:x,clientY:y}))Object.defineProperty(e,k,{value:v});
   (type==='pointerdown'?pad:win).dispatchEvent(e);return e;
  }
  const idle=()=>{assert.deepEqual(binding.stick,{x:0,z:0,run:false});assert.equal(captured,null);assert.equal(aims,0);assert.equal(flicks.length,0);};
  return run({fire,idle,binding,bounds:v=>{bounds={...bounds,...v};},error:v=>{captureError=v;},attempts:()=>attempts});
 }finally{for(const [k,d] of saved)if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}
}
for(const kind of ['touch','mouse','pen'])test(`${kind}: an invalid initiating sample does not claim the event`,()=>fixture(f=>{
 assert.equal(f.fire('pointerdown',{kind,x:NaN}).defaultPrevented,false);f.idle();assert.equal(f.attempts(),0);
 f.bounds({width:0});assert.equal(f.fire('pointerdown',{kind}).defaultPrevented,false);f.idle();
 f.bounds({width:100});assert.equal(f.fire('pointerdown',{kind}).defaultPrevented,true);assert.equal(f.binding.stick.run,true);
}));
for(const kind of ['touch','mouse','pen'])test(`${kind}: a primary-up observation cannot acquire or claim a new press`,()=>fixture(f=>{
 assert.equal(f.fire('pointerdown',{kind,buttons:0}).defaultPrevented,false);f.idle();assert.equal(f.attempts(),0);
 assert.equal(f.fire('pointerdown',{kind}).defaultPrevented,true);assert.equal(f.binding.stick.run,true);
}));
test('a capture NotFoundError leaves a retired press unclaimed and allows a new contact',()=>fixture(f=>{
 f.error(new DOMException('pointer inactive','NotFoundError'));
 assert.equal(f.fire('pointerdown').defaultPrevented,false);f.idle();assert.equal(f.attempts(),1);
 f.error(null);assert.equal(f.fire('pointerdown',{id:8}).defaultPrevented,true);assert.equal(f.binding.stick.run,true);
}));
test('non-NotFoundError capture failure retains the global movement fallback',()=>fixture(f=>{
 f.error(new DOMException('capture unavailable','InvalidStateError'));
 assert.equal(f.fire('pointerdown').defaultPrevented,true);assert.equal(f.binding.stick.run,true);
 f.fire('pointermove',{x:1});assert.ok(f.binding.stick.x<0);
 f.fire('pointerup',{buttons:0});assert.deepEqual(f.binding.stick,{x:0,z:0,run:false});
}));
