// tests/gameplay-stick-touchstart-recovery.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {bindStick} from '../src/thumbstick.js';

function fixture(run){
 const saved=new Map(['window','document'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const win=new EventTarget(),doc=new EventTarget(),pad=new EventTarget(),button={};
 const flicks=[];let captured=null;
 Object.assign(pad,{style:{setProperty(){},removeProperty(){}},classList:{add(){},remove(){},toggle(){}},
  getBoundingClientRect:()=>({left:0,top:0,width:100,height:100}),setPointerCapture:id=>{captured=id;},
  hasPointerCapture:id=>captured===id,releasePointerCapture:()=>{captured=null;},contains:x=>x===pad});
 try{
  Object.defineProperties(globalThis,{window:{configurable:true,value:win},document:{configurable:true,value:doc}});
  const binding=bindStick(pad,()=>true,()=>{},flick=>flicks.push(flick));
  function fire(type,fields,target=win){const e=new Event(type,{cancelable:true});for(const [key,value] of Object.entries(fields))Object.defineProperty(e,key,{value});target.dispatchEvent(e);}
  const touch=(identifier,target=pad,clientX=99)=>({identifier,clientX,clientY:50,target});
  const down=(pointerId=7,clientX=99,timeStamp=10)=>fire('pointerdown',{pointerId,pointerType:'touch',clientX,clientY:50,button:0,buttons:1,timeStamp},pad);
  const start=(changedTouches,touches=changedTouches,timeStamp=10)=>fire('touchstart',{changedTouches,touches,timeStamp});
  const owner=touch(101);down();start([owner]);assert.equal(binding.stick.run,true);
  const neutral=()=>{assert.deepEqual(binding.stick,{x:0,z:0,run:false});assert.equal(captured,null);assert.equal(flicks.filter(Boolean).length,0);};
  return run({binding,touch,down,start,owner,neutral,flicks,button});
 }finally{for(const [k,d] of saved)if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}
}
for(const reuse of [false,true])test(`new touchstart retires a missing owner${reuse?' with a reused identifier':''} without a flick`,()=>fixture(f=>{
 const next=f.touch(reuse?101:205,f.button,10);
 // The initiating release was not delivered. This new contact is authoritative evidence.
 f.start([next],[next],30);f.neutral();
 const fresh=f.touch(302,f.owner.target,10);f.down(8,10,50);f.start([fresh],[next,fresh],50);
 assert.ok(f.binding.stick.x<0);
}));
test('a distinct new touch preserves a still-live steering owner',()=>fixture(f=>{
 const next=f.touch(205,f.button,10),before={...f.binding.stick};
 f.start([next],[f.owner,next],30);assert.deepEqual(f.binding.stick,before);assert.equal(f.flicks.filter(Boolean).length,0);
}));
test('incomplete compatibility evidence does not retire a live owner',()=>fixture(f=>{
 const before={...f.binding.stick};f.start(undefined,[f.owner],30);
 assert.deepEqual(f.binding.stick,before);
}));
