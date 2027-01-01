// tests/gameplay-stick-release-ownership.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {bindStick} from '../src/thumbstick.js';

const neutral={x:0,z:0,run:false};
function fixture(run){
 const saved=new Map(['window','document'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const win=new EventTarget(),doc=new EventTarget(),pad=new EventTarget(),other={};
 const flicks=[],classes=new Set();let captured=null,aims=0;
 Object.assign(pad,{style:{setProperty(){},removeProperty(){}},
  classList:{add:(...xs)=>xs.forEach(x=>classes.add(x)),remove:(...xs)=>xs.forEach(x=>classes.delete(x)),toggle:(x,on)=>on?classes.add(x):classes.delete(x)},
  getBoundingClientRect:()=>({left:0,top:0,width:100,height:100}),
  setPointerCapture:id=>{captured=id;},hasPointerCapture:id=>captured===id,releasePointerCapture:()=>{captured=null;},contains:x=>x===pad});
 // Model a previously registered owner consuming the release at window capture.
 for(const type of ['pointerup','touchend'])win.addEventListener(type,e=>{if(e.claimed)e.preventDefault();},true);
 try{
  Object.defineProperties(globalThis,{window:{configurable:true,value:win},document:{configurable:true,value:doc}});
  const binding=bindStick(pad,()=>true,()=>aims++,flick=>flicks.push(flick));
  function fire(type,{id=1,kind='touch',stamp=10,claimed=false,touches=[],x=99,buttons=type==='pointerdown'?1:0}={}){
   const e=new Event(type,{cancelable:true});
   for(const [key,value] of Object.entries({pointerId:id,pointerType:kind,timeStamp:stamp,claimed,touches,clientX:x,clientY:50,button:0,buttons}))
    Object.defineProperty(e,key,{value});
   win.dispatchEvent(e);
   if(type==='pointerdown')pad.dispatchEvent(e);
   return e;
  }
  const clean=()=>{assert.deepEqual(binding.stick,neutral);assert.equal(classes.size,0);assert.equal(captured,null);};
  return run({binding,fire,flicks,clean,pad,other,aims:()=>aims});
 }finally{for(const [k,d] of saved)if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}
}
for(const release of ['pointerup','touchend']){
 test(`${release}: a consumed release clears ownership without a deferred movement edge`,()=>fixture(f=>{
  f.fire('pointerdown');assert.equal(f.binding.stick.run,true);const before=f.aims();
  const e=f.fire(release,{stamp:40,claimed:true});assert.equal(e.defaultPrevented,true);
  f.clean();assert.equal(f.aims(),before+1);assert.equal(f.flicks.at(-1),null);
  const count=f.flicks.length;f.fire('lostpointercapture',{stamp:41});assert.equal(f.flicks.length,count);
 }));
 test(`${release}: genuine release retains exactly one quick flick and allows reacquisition`,()=>fixture(f=>{
  f.fire('pointerdown');f.fire(release,{stamp:40});f.clean();
  assert.ok(f.flicks.at(-1)?.x>0);assert.equal(f.flicks.filter(Boolean).length,1);
  f.fire('lostpointercapture',{stamp:41});assert.equal(f.flicks.filter(Boolean).length,1);
  f.fire('pointerdown',{id:2,x:10,stamp:50});assert.ok(f.binding.stick.x<0);
  f.fire(release,{id:2,stamp:70});f.clean();assert.ok(f.flicks.at(-1)?.x<0);
 }));
 test(`${release}: sampled or late movement cannot generate another flick`,()=>fixture(f=>{
  f.fire('pointerdown');f.binding.markSampled();f.fire(release,{stamp:40});f.clean();assert.equal(f.flicks.at(-1),null);
  f.fire('pointerdown',{id:2,stamp:50});f.fire(release,{id:2,stamp:160});f.clean();assert.equal(f.flicks.at(-1),null);
 }));
}
test('a consumed unrelated release cannot retire the held stick',()=>fixture(f=>{
 f.fire('pointerdown');const before={...f.binding.stick};
 f.fire('pointerup',{id:2,stamp:20,claimed:true});
 f.fire('touchend',{id:2,stamp:21,claimed:true,touches:[{target:f.pad}]});
 assert.deepEqual(f.binding.stick,before);assert.equal(f.flicks.filter(Boolean).length,0);
 f.fire('pointerup',{stamp:40});f.clean();assert.equal(f.flicks.filter(Boolean).length,1);
}));
test('pointer and touch cancellation never produce a flick',()=>fixture(f=>{
 f.fire('pointerdown');f.fire('pointercancel',{stamp:40});f.clean();assert.equal(f.flicks.at(-1),null);
 f.fire('pointerdown',{id:2,stamp:50});f.fire('touchcancel',{id:2,stamp:70});f.clean();assert.equal(f.flicks.at(-1),null);
}));
