// tests/gameplay-stick-press-ownership.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {bindStick} from '../src/thumbstick.js';

function fixture(run){
 const saved=new Map(['window','document'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const win=new EventTarget(),doc=new EventTarget(),pad=new EventTarget();
 const classes=new Set(),flicks=[];let aims=0,captures=0;
 Object.assign(pad,{style:{setProperty(){},removeProperty(){}},classList:{add(...xs){xs.forEach(x=>classes.add(x));},remove(...xs){xs.forEach(x=>classes.delete(x));},toggle(x,on){if(on)classes.add(x);else classes.delete(x);}},getBoundingClientRect:()=>({left:0,top:0,width:100,height:100}),setPointerCapture(){captures++;},hasPointerCapture:()=>false,contains:()=>false});
 try{
  Object.defineProperties(globalThis,{window:{configurable:true,value:win},document:{configurable:true,value:doc}});
  const binding=bindStick(pad,()=>true,()=>aims++,flick=>flicks.push(flick));
  function fire(type,{id=1,kind='mouse',buttons=1,x=99,claimed=false}={}){
   const e=new Event(type,{cancelable:true});
   Object.defineProperties(e,{pointerId:{value:id},pointerType:{value:kind},buttons:{value:buttons},button:{value:0},clientX:{value:x},clientY:{value:50}});
   if(claimed)e.preventDefault();
   (type==='pointerdown'?pad:win).dispatchEvent(e);
  }
  return run({binding,fire,classes,flicks,aims:()=>aims,captures:()=>captures});
 }finally{for(const [k,d] of saved)if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}
}
for(const kind of ['mouse','touch','pen'])test(`${kind}: a previously claimed press cannot acquire steering, run, capture or flick`,()=>fixture(f=>{
 f.fire('pointerdown',{kind,claimed:true});
 assert.deepEqual(f.binding.stick,{x:0,z:0,run:false});
 assert.equal(f.classes.has('tracking'),false);assert.equal(f.captures(),0);assert.equal(f.aims(),0);
 f.fire('pointermove',{kind,x:10});f.fire('pointerup',{kind,buttons:0});
 assert.equal(f.flicks.length,0);assert.equal(f.aims(),0);
 f.fire('pointerdown',{id:2,kind});assert.equal(f.binding.stick.run,true);assert.equal(f.captures(),1);
 f.fire('pointermove',{id:2,kind,x:10});assert.ok(f.binding.stick.x<0);
 f.fire('pointerup',{id:2,kind,buttons:0});assert.deepEqual(f.binding.stick,{x:0,z:0,run:false});
 if(kind==='touch')assert.ok(f.flicks.at(-1)?.x<0);
}));
test('a claimed second pointer cannot displace an existing owner',()=>fixture(f=>{
 f.fire('pointerdown',{kind:'touch'});const before={...f.binding.stick};const n=f.aims();
 f.fire('pointerdown',{id:2,kind:'touch',claimed:true,x:10});
 f.fire('pointermove',{id:2,kind:'touch',x:10});f.fire('pointerup',{id:2,kind:'touch',buttons:0});
 assert.deepEqual(f.binding.stick,before);assert.equal(f.aims(),n);assert.equal(f.captures(),1);
 f.fire('pointerup',{kind:'touch',buttons:0});assert.deepEqual(f.binding.stick,{x:0,z:0,run:false});
}));
