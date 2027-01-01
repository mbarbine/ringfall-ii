// tests/gameplay-stick-detached-owner.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {bindStick} from '../src/thumbstick.js';

const neutral={x:0,z:0,run:false};
function fixture(run){
 const saved=new Map(['window','document'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const target=()=>({listeners:new Map(),addEventListener(type,fn,opts){
  const list=this.listeners.get(type)??[];list.push({fn,capture:opts===true||opts?.capture===true});this.listeners.set(type,list);
 }});
 const win=target(),doc=target(),pad=target(),other=target(),classes=new Set(),styles=new Map(),flicks=[];
 let captured=null,aims=0,captureCalls=0,enabled=true;
 Object.assign(pad,{isConnected:true,style:{setProperty:(k,v)=>styles.set(k,v),removeProperty:k=>styles.delete(k)},
  classList:{add:(...xs)=>xs.forEach(x=>classes.add(x)),remove:(...xs)=>xs.forEach(x=>classes.delete(x)),toggle:(x,on)=>on?classes.add(x):classes.delete(x)},
  getBoundingClientRect:()=>({left:0,top:0,width:100,height:100}),setPointerCapture(id){captureCalls++;captured=id;},
  hasPointerCapture:id=>captured===id,releasePointerCapture(){captured=null;},contains:x=>x===pad});
 try{
  Object.defineProperties(globalThis,{window:{configurable:true,value:win},document:{configurable:true,value:doc}});
  const binding=bindStick(pad,()=>enabled,()=>aims++,flick=>flicks.push(flick));
  function fire(type,{dest=pad,id=1,kind='touch',buttons=1,button=0,x=99,stamp=10,touches=[]}={}){
   const path=dest===pad?[pad,win]:dest===other?[other,win]:[win];
   const e={type,pointerId:id,pointerType:kind,buttons,button,clientX:x,clientY:50,timeStamp:stamp,touches,preventDefault(){this.defaultPrevented=true;}};
   for(const t of [...path].reverse())for(const l of t.listeners.get(type)??[])if(l.capture)l.fn(e);
   for(const t of path)for(const l of t.listeners.get(type)??[])if(!l.capture)l.fn(e);
   return e;
  }
  const detach=()=>{pad.isConnected=false;captured=null;};
  const reconnect=()=>{pad.isConnected=true;};
  const clean=()=>{assert.deepEqual(binding.stick,neutral);assert.equal(classes.size,0);assert.equal(styles.size,0);assert.equal(flicks.at(-1),null);};
  return run({binding,fire,other,pad,detach,reconnect,clean,flicks,setActive:value=>{enabled=value;},aims:()=>aims,captureCalls:()=>captureCalls});
 }finally{for(const [k,d] of saved)if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}
}
for(const kind of ['touch','mouse','pen']){
 test(`${kind}: owned motion after detachment cancels instead of steering`,()=>fixture(f=>{
  f.fire('pointerdown',{kind});assert.equal(f.binding.stick.run,true);const before=f.aims();
  f.detach();f.fire('pointermove',{dest:f.other,kind,x:10});f.clean();assert.equal(f.aims(),before+1);
  f.fire('pointerup',{dest:f.other,kind,buttons:0,stamp:40});assert.equal(f.aims(),before+1);f.clean();
  f.reconnect();f.fire('pointerdown',{id:2,kind,x:10});assert.ok(f.binding.stick.x<0);
 }));
 test(`${kind}: new physical input cannot inherit a disconnected owner's steering`,()=>fixture(f=>{
  f.fire('pointerdown',{kind});assert.equal(f.binding.stick.run,true);const before=f.aims();
  f.detach();f.fire('pointerdown',{dest:f.other,id:2,kind:'touch'});f.clean();assert.equal(f.aims(),before+1);
  f.fire('pointermove',{dest:f.other,id:1,kind,x:10});assert.equal(f.aims(),before+1);
  f.reconnect();f.fire('pointerdown',{id:3,kind,x:10});assert.ok(f.binding.stick.x<0);
 }));
 test(`${kind}: disconnected pad cannot claim a new press`,()=>fixture(f=>{
  f.detach();const e=f.fire('pointerdown',{kind});assert.notEqual(e.defaultPrevented,true);
  assert.deepEqual(f.binding.stick,neutral);assert.equal(f.captureCalls(),0);assert.equal(f.aims(),0);
  f.reconnect();f.fire('pointerdown',{kind});assert.equal(f.binding.stick.run,true);
 }));
}
for(const event of ['pointerup','touchend'])test(`detachment before ${event} cannot produce a phantom touch flick`,()=>fixture(f=>{
 f.fire('pointerdown');const before=f.aims();f.detach();f.fire(event,{dest:f.other,buttons:0,stamp:40});
 f.clean();assert.equal(f.aims(),before+1);f.fire('pointerup',{dest:f.other,buttons:0,stamp:41});assert.equal(f.aims(),before+1);
}));
test('connected touch ownership survives another control and releases as a genuine flick',()=>fixture(f=>{
 f.fire('pointerdown');const before=f.aims();f.fire('pointerdown',{dest:f.other,id:2});
 f.fire('pointermove',{dest:f.other,id:2,x:10});f.fire('pointerup',{dest:f.other,id:2,buttons:0});
 assert.equal(f.aims(),before);assert.equal(f.binding.stick.run,true);
 f.fire('pointerup',{dest:f.other,buttons:0,stamp:40});assert.deepEqual(f.binding.stick,neutral);assert.ok(f.flicks.at(-1)?.x>0);
}));
for(const event of ['pointermove','pointerover','pointerup','touchcancel'])test(`detached owner is retired on unrelated ${event}`,()=>fixture(f=>{
 f.fire('pointerdown');const before=f.aims();f.detach();f.fire(event,{dest:f.other,id:2,touches:[{target:f.pad}]});
 f.clean();assert.equal(f.aims(),before+1);f.fire('lostpointercapture',{dest:f.other});assert.equal(f.aims(),before+1);
}));

// A primary down with a recycled ID cannot belong to the previous contact.
// Model a missed release, not an actual browser or device match.
for(const [oldKind,newKind] of [['touch','touch'],['touch','mouse'],['pen','touch']]){
 test(`${oldKind} to ${newKind}: recycled pointer cannot lend old steering to another control`,()=>fixture(f=>{
  f.fire('pointerdown',{kind:oldKind,stamp:10});assert.equal(f.binding.stick.run,true);
  const before=f.aims();
  f.fire('pointerdown',{dest:f.other,kind:newKind,stamp:40});
  f.clean();assert.equal(f.aims(),before+1);
  f.fire('pointerup',{dest:f.other,kind:newKind,buttons:0,stamp:50});
  f.clean();assert.equal(f.aims(),before+1);
 }));
 test(`${oldKind} to ${newKind}: recycled pointer may begin fresh steering on the pad`,()=>fixture(f=>{
  f.fire('pointerdown',{kind:oldKind,stamp:10});assert.ok(f.binding.stick.x>0);
  const before=f.aims();
  const e=f.fire('pointerdown',{kind:newKind,x:10,stamp:40});
  assert.equal(e.defaultPrevented,true);assert.ok(f.binding.stick.x<0);
  assert.equal(f.captureCalls(),2);assert.equal(f.aims(),before+2);assert.equal(f.flicks.at(-1),null);
  f.fire('pointerup',{kind:newKind,buttons:0,stamp:60});assert.deepEqual(f.binding.stick,neutral);
  if(newKind==='touch')assert.ok(f.flicks.at(-1)?.x<0);else assert.equal(f.flicks.at(-1),null);
 }));
}
test('unrelated touch and nonprimary mouse contacts cannot retire an attached touch owner',()=>fixture(f=>{
 f.fire('pointerdown');const before=f.aims();
 f.fire('pointerdown',{dest:f.other,id:2,kind:'touch'});
 // Distinct live devices must have distinct pointer IDs.
 f.fire('pointerdown',{dest:f.other,id:3,kind:'mouse',button:2,buttons:2});
 assert.equal(f.aims(),before);assert.equal(f.binding.stick.run,true);
 f.fire('pointerup',{buttons:0,stamp:40});assert.ok(f.flicks.at(-1)?.x>0);
}));

test('a nonprimary press on a reused pointer ID retires a missed touch release',()=>fixture(f=>{
 f.fire('pointerdown');const before=f.aims();
 f.fire('pointerdown',{dest:f.other,kind:'mouse',button:2,buttons:2});
 f.clean();assert.equal(f.aims(),before+1);
 f.fire('pointerup',{dest:f.other,kind:'mouse',buttons:0,stamp:40});
 f.clean();assert.equal(f.aims(),before+1);
}));

// A live pad can temporarily lose input ownership (pause, help or overlay).
// An unrelated physical event while unavailable must retire the old owner.
for(const event of ['pointerdown','pointermove','pointerover','pointerup','pointercancel','lostpointercapture','touchend','touchcancel'])test(`inactive owner is retired on unrelated ${event}`,()=>fixture(f=>{
 f.fire('pointerdown');assert.equal(f.binding.stick.run,true);const before=f.aims();
 f.setActive(false);
 f.fire(event,{dest:f.other,id:2,touches:[{target:f.pad}],stamp:30});
 f.clean();assert.equal(f.aims(),before+1);
 f.setActive(true);
 f.fire('pointermove',{dest:f.other,id:1,x:10,stamp:35});f.clean();assert.equal(f.aims(),before+1);
 const next=f.fire('pointerdown',{id:3,x:10,stamp:40});assert.equal(next.defaultPrevented,true);
 assert.equal(f.captureCalls(),2);assert.ok(f.binding.stick.x<0);
 f.fire('pointerup',{id:3,buttons:0,stamp:50});assert.ok(f.flicks.at(-1)?.x<0);
}));

// A previous capture target can lose capture while this pad is the new owner.
// The current pending capture, not the old event's pointer ID alone, owns steering.
for(const kind of ['touch','mouse','pen'])test(`${kind}: capture transfer cannot cancel the new pad owner`,()=>fixture(f=>{
 f.fire('pointerdown',{kind,stamp:10});const before=f.aims(),flickCount=f.flicks.length;
 f.fire('lostpointercapture',{dest:f.other,kind,stamp:20});
 assert.equal(f.binding.stick.run,true);assert.equal(f.aims(),before);assert.equal(f.flicks.length,flickCount);
 f.fire('pointermove',{kind,x:10,stamp:30});assert.ok(f.binding.stick.x<0);
 f.fire('pointerup',{kind,buttons:0,stamp:40});assert.deepEqual(f.binding.stick,neutral);
 if(kind==='touch')assert.ok(f.flicks.at(-1)?.x<0);else assert.equal(f.flicks.at(-1),null);
}));
