// tests/gameplay-stick-retargeted-release.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {bindStick} from '../src/thumbstick.js';

// Model capture/target/bubble ordering, including a disconnected pad's
// lostpointercapture retargeted to document. This is not a browser test.
function fixture(run){
 const saved=new Map(['window','document'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const target=()=>({listeners:new Map(),addEventListener(type,fn,opts){
  const list=this.listeners.get(type)??[];list.push({fn,capture:opts===true||opts?.capture===true});this.listeners.set(type,list);
 }});
 const win=target(),doc=target(),pad=target(),classes=new Set(),style=new Map(),flicks=[];
 let captured=null,aims=0;
 Object.assign(pad,{style:{setProperty:(k,v)=>style.set(k,v),removeProperty:k=>style.delete(k)},
  classList:{add:(...xs)=>xs.forEach(x=>classes.add(x)),remove:(...xs)=>xs.forEach(x=>classes.delete(x)),toggle:(x,on)=>on?classes.add(x):classes.delete(x)},
  getBoundingClientRect:()=>({left:0,top:0,width:100,height:100}),
  setPointerCapture(id){captured=id;},hasPointerCapture:id=>captured===id,releasePointerCapture(){captured=null;},contains:x=>x===pad});
 try{
  Object.defineProperties(globalThis,{window:{configurable:true,value:win},document:{configurable:true,value:doc}});
  const binding=bindStick(pad,()=>true,()=>aims++,flick=>flicks.push(flick));
  function fire(type,{dest=pad,id=1,kind='touch',buttons=1,x=99,stamp=20,stop=false}={}){
   const path=dest===pad?[pad,doc,win]:dest===doc?[doc,win]:[win];
   const e={type,pointerId:id,pointerType:kind,buttons,button:0,clientX:x,clientY:50,timeStamp:stamp,preventDefault(){}};
   for(const t of [...path].reverse())for(const l of t.listeners.get(type)??[])if(l.capture)l.fn(e);
   for(const t of path){if(t===dest&&stop)break;for(const l of t.listeners.get(type)??[])if(!l.capture)l.fn(e);}
  }
  return run({binding,fire,pad,doc,win,classes,style,flicks,aims:()=>aims,detach(){captured=null;}});
 }finally{for(const [k,d] of saved)if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}
}
const neutral={x:0,z:0,run:false};
for(const kind of ['touch','mouse','pen'])test(`${kind}: retargeted capture loss clears steering and allows a fresh owner`,()=>fixture(f=>{
 f.fire('pointerdown',{kind});assert.equal(f.binding.stick.run,true);
 f.fire('lostpointercapture',{dest:f.doc,id:2,kind});assert.equal(f.binding.stick.run,true);
 f.detach();const before=f.aims();
 f.fire('lostpointercapture',{dest:f.doc,kind,stop:true});
 assert.deepEqual(f.binding.stick,neutral);assert.equal(f.classes.size,0);assert.equal(f.style.size,0);
 assert.equal(f.flicks.at(-1),null);assert.equal(f.aims(),before+1);
 f.fire('pointermove',{dest:f.win,kind,x:10});f.fire('pointerup',{dest:f.win,kind,buttons:0});
 assert.deepEqual(f.binding.stick,neutral);assert.equal(f.aims(),before+1);
 f.fire('pointerdown',{id:3,kind,x:10});assert.ok(f.binding.stick.x<0);
 f.fire('pointerup',{dest:f.win,id:3,kind,buttons:0});assert.deepEqual(f.binding.stick,neutral);
}));
test('ordinary capture loss on the pad neutralizes once across both listeners',()=>fixture(f=>{
 f.fire('pointerdown');const before=f.aims(),flickCount=f.flicks.length;
 f.detach();f.fire('lostpointercapture');
 assert.deepEqual(f.binding.stick,neutral);assert.equal(f.aims(),before+1);
 assert.equal(f.flicks.length,flickCount+1);assert.equal(f.flicks.at(-1),null);
 f.fire('lostpointercapture',{dest:f.doc});assert.equal(f.flicks.length,flickCount+1);
}));
test('genuine quick touch release still generates exactly one flick',()=>fixture(f=>{
 f.fire('pointerdown',{stamp:10});f.fire('pointerup',{dest:f.win,stamp:40,buttons:0});
 assert.ok(f.flicks.at(-1)?.x>0);assert.equal(f.flicks.length,2);
 f.fire('lostpointercapture',{dest:f.doc});assert.equal(f.flicks.length,2);
 assert.deepEqual(f.binding.stick,neutral);
}));
