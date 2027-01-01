// tests/gameplay-stick-capture.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {bindStick} from '../src/thumbstick.js';

function fixture(run,captureError=Error('capture unavailable')){
 const saved=new Map(['window','document'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const target=()=>({listeners:new Map(),addEventListener(type,fn,opts){
  const list=this.listeners.get(type)??[];list.push({fn,capture:opts===true||opts?.capture===true});this.listeners.set(type,list);
 }});
 const win=target(),doc=target(),pad=target(),child=target(),outside=target();
 const classes=new Set(),flicks=[];let aims=0,active=true;
 Object.assign(pad,{style:{setProperty(){},removeProperty(){}},classList:{add(...xs){xs.forEach(x=>classes.add(x));},remove(...xs){xs.forEach(x=>classes.delete(x));},toggle(x,on){if(on)classes.add(x);else classes.delete(x);}},getBoundingClientRect:()=>({left:0,top:0,width:100,height:100}),setPointerCapture(){throw captureError;},hasPointerCapture:()=>false,contains:x=>x===pad||x===child});
 try{
  Object.defineProperties(globalThis,{window:{configurable:true,value:win},document:{configurable:true,value:doc}});
  const binding=bindStick(pad,()=>active,()=>aims++,flick=>flicks.push(flick));
  function fire(type,{dest=child,id=1,kind='mouse',buttons=1,x=90,z=50,stamp=10,stop=false}={}){
   const path=dest===child?[child,pad,win]:dest===pad?[pad,win]:[outside,win];
   const e={type,pointerId:id,pointerType:kind,buttons,button:0,clientX:x,clientY:z,timeStamp:stamp,composedPath:()=>path,preventDefault(){}};
   for(const t of [...path].reverse())for(const l of t.listeners.get(type)??[])if(l.capture)l.fn(e);
   for(const t of path){if(t===child&&stop)break;for(const l of t.listeners.get(type)??[])if(!l.capture)l.fn(e);}
  }
  return run({binding,fire,pad,outside,classes,flicks,aims:()=>aims,setActive:v=>{active=v;}});
 }finally{for(const [k,d] of saved)if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}
}
test('owned steering observes descendant movement even when bubbling stops',()=>fixture(f=>{
 f.fire('pointerdown');assert.ok(f.binding.stick.x>0);const n=f.aims();
 f.fire('pointermove',{x:10,stop:true});assert.ok(f.binding.stick.x<0);assert.equal(f.aims(),n+1);
}));
test('primary mouse release in a stopped descendant chord neutralizes once',()=>fixture(f=>{
 f.fire('pointerdown',{x:99});assert.equal(f.binding.stick.run,true);const n=f.aims();
 f.fire('pointermove',{buttons:2,stop:true});assert.deepEqual(f.binding.stick,{x:0,z:0,run:false});assert.equal(f.classes.has('tracking'),false);assert.equal(f.aims(),n+1);assert.equal(f.flicks.at(-1),null);
 f.fire('pointerup',{buttons:0});assert.equal(f.aims(),n+1);
}));
test('ordinary in-pad and outside movement are each processed once',()=>fixture(f=>{
 f.fire('pointerdown');let n=f.aims();f.fire('pointermove',{x:10});assert.equal(f.aims(),++n);assert.ok(f.binding.stick.x<0);
 f.fire('pointermove',{dest:f.outside,x:99});assert.equal(f.aims(),++n);assert.equal(f.binding.stick.run,true);
 f.fire('pointerup',{dest:f.outside,buttons:0});assert.equal(f.aims(),++n);assert.equal(f.binding.stick.run,false);
}));
test('unrelated pointer cannot clear touch ownership; ordinary quick touch retains flick',()=>fixture(f=>{
 f.fire('pointerdown',{kind:'touch'});let n=f.aims();f.fire('pointermove',{id:2,buttons:0,stop:true});assert.equal(f.aims(),n);assert.ok(f.binding.stick.x>0);
 f.fire('pointerup',{kind:'touch',buttons:0,stamp:40});assert.ok(f.flicks.at(-1).x>0);assert.deepEqual(f.binding.stick,{x:0,z:0,run:false});
}));
test('inactive owned movement cancels without an artificial flick',()=>fixture(f=>{
 f.fire('pointerdown',{kind:'touch'});f.setActive(false);f.fire('pointermove',{kind:'touch',stop:true});assert.deepEqual(f.binding.stick,{x:0,z:0,run:false});assert.equal(f.flicks.at(-1),null);
}));
test('pen tip release while barrel remains held clears steering and cannot reacquire on hover',()=>fixture(f=>{
 f.fire('pointerdown',{kind:'pen',x:99});assert.equal(f.binding.stick.run,true);let n=f.aims();
 f.fire('pointermove',{kind:'pen',buttons:3,x:10});assert.ok(f.binding.stick.x<0);assert.equal(f.aims(),++n);
 f.fire('pointermove',{kind:'pen',buttons:2,x:99,stop:true});assert.deepEqual(f.binding.stick,{x:0,z:0,run:false});
 assert.equal(f.classes.has('tracking'),false);assert.equal(f.aims(),++n);assert.equal(f.flicks.at(-1),null);
 f.fire('pointermove',{kind:'pen',buttons:2,x:99});f.fire('pointerup',{kind:'pen',buttons:0});assert.equal(f.aims(),n);
 f.fire('pointerdown',{id:2,kind:'pen',x:99});assert.equal(f.binding.stick.run,true);
 f.fire('pointerup',{id:2,kind:'pen',buttons:0});assert.deepEqual(f.binding.stick,{x:0,z:0,run:false});
}));
test('pen hover from a different pointer cannot cancel active touch steering',()=>fixture(f=>{
 f.fire('pointerdown',{kind:'touch',x:99});const n=f.aims();
 f.fire('pointermove',{id:2,kind:'pen',buttons:2});assert.equal(f.binding.stick.run,true);assert.equal(f.aims(),n);
 f.fire('pointerup',{kind:'touch',buttons:0,stamp:40});assert.ok(f.flicks.at(-1)?.x>0);
}));

for(const kind of ['touch','mouse','pen'])test(`${kind}: inactive pointer cannot latch steering after capture rejection`,()=>fixture(f=>{
 f.fire('pointerdown',{kind,x:99});
 assert.deepEqual(f.binding.stick,{x:0,z:0,run:false});
 assert.equal(f.classes.has('tracking'),false);assert.equal(f.aims(),0);assert.equal(f.flicks.length,0);
 f.fire('pointermove',{kind,x:10});f.fire('pointerup',{kind,buttons:0,stamp:40});
 assert.deepEqual(f.binding.stick,{x:0,z:0,run:false});assert.equal(f.aims(),0);assert.equal(f.flicks.length,0);
},new DOMException('pointer no longer active','NotFoundError')));

for(const kind of ['mouse','pen'])test(`${kind}: reentry after primary release clears steering without movement`,()=>fixture(f=>{
 f.fire('pointerdown',{kind,x:99});assert.equal(f.binding.stick.run,true);const n=f.aims();
 f.fire('pointerover',{kind,id:2,buttons:0,stop:true});assert.equal(f.binding.stick.run,true);
 f.fire('pointerover',{kind,buttons:1,x:10,stop:true});assert.ok(f.binding.stick.x>0);assert.equal(f.aims(),n);
 f.fire('pointerover',{kind,buttons:0,stop:true});assert.deepEqual(f.binding.stick,{x:0,z:0,run:false});
 assert.equal(f.classes.has('tracking'),false);assert.equal(f.aims(),n+1);assert.equal(f.flicks.at(-1),null);
 f.fire('pointerup',{kind,buttons:0});assert.equal(f.aims(),n+1);
 f.fire('pointerdown',{kind,x:10});assert.ok(f.binding.stick.x<0);
 f.fire('pointerup',{kind,buttons:0});assert.deepEqual(f.binding.stick,{x:0,z:0,run:false});
}));
test('touch reentry never cancels a held thumb or manufactures a flick',()=>fixture(f=>{
 f.fire('pointerdown',{kind:'touch',x:99});const n=f.aims();
 // A held touch reports its primary button; zero is explicit release evidence.
 f.fire('pointerover',{kind:'touch',buttons:1,stop:true});assert.equal(f.binding.stick.run,true);assert.equal(f.aims(),n);
 f.fire('pointerup',{kind:'touch',buttons:0,stamp:40});assert.ok(f.flicks.at(-1)?.x>0);
}));

test('touch reentry with explicit primary release retires stale steering without a flick',()=>fixture(f=>{
 f.fire('pointerdown',{kind:'touch',x:99});const n=f.aims();
 f.fire('pointerover',{kind:'touch',buttons:0,stop:true});assert.deepEqual(f.binding.stick,{x:0,z:0,run:false});
 assert.equal(f.aims(),n+1);assert.equal(f.flicks.at(-1),null);
 f.fire('pointerup',{kind:'touch',buttons:0,stamp:40});assert.equal(f.aims(),n+1);assert.equal(f.flicks.filter(Boolean).length,0);
}));

for(const kind of ['mouse','pen'])test(`${kind}: a fresh press after an unobserved release cannot steer an unrelated control`,()=>fixture(f=>{
 f.fire('pointerdown',{kind,x:99});assert.equal(f.binding.stick.run,true);const n=f.aims();
 // No pointerup, hover, blur or movement was delivered between presses.
 f.fire('pointerdown',{kind,dest:f.outside,x:10,stamp:100});
 assert.deepEqual(f.binding.stick,{x:0,z:0,run:false});assert.equal(f.aims(),n+1);
 assert.equal(f.classes.has('tracking'),false);assert.equal(f.flicks.at(-1),null);
 f.fire('pointermove',{kind,dest:f.outside,x:99});assert.equal(f.aims(),n+1);
 f.fire('pointerup',{kind,dest:f.outside,buttons:0});assert.equal(f.aims(),n+1);
 f.fire('pointerdown',{kind,x:10,stamp:150});assert.ok(f.binding.stick.x<0);
}));
for(const kind of ['mouse','pen'])test(`${kind}: a fresh press on the pad uses the new direction after missing release`,()=>fixture(f=>{
 f.fire('pointerdown',{kind,x:99});assert.equal(f.binding.stick.run,true);
 f.fire('pointerdown',{kind,x:10,stamp:100});assert.ok(f.binding.stick.x<0);
 assert.equal(f.binding.stick.run,false);assert.equal(f.flicks.at(-1),null);
 f.fire('pointerup',{kind,buttons:0});assert.deepEqual(f.binding.stick,{x:0,z:0,run:false});
}));
test('fresh unrelated pointerdown cannot cancel the active touch stick',()=>fixture(f=>{
 f.fire('pointerdown',{kind:'touch',x:99});const n=f.aims();
 f.fire('pointerdown',{kind:'mouse',id:2,dest:f.outside});assert.equal(f.aims(),n);
 assert.equal(f.binding.stick.run,true);
 f.fire('pointerup',{kind:'touch',buttons:0,stamp:40});assert.ok(f.flicks.at(-1)?.x>0);
}));
