// tests/gameplay-input-page-lifecycle.test.js
// Verify that lifecycle transitions invoke the existing input reset path.
import test from 'node:test';
import assert from 'node:assert/strict';
import {Input} from '../src/input.js';

function fixture(run){
 const saved=new Map(['window','document','navigator'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const win=new EventTarget(),doc=new EventTarget();
 const node={hidden:true,dataset:{},style:{setProperty(){},removeProperty(){}},classList:{toggle(){},add(){},remove(){}},setAttribute(){},addEventListener(){}};
 Object.assign(doc,{visibilityState:'visible',getElementById:()=>node,querySelector:()=>node,querySelectorAll:()=>[]});
 try{
  Object.defineProperties(globalThis,{window:{configurable:true,value:win},document:{configurable:true,value:doc},navigator:{configurable:true,value:{getGamepads:()=>[]}}});
  const input=new Input(()=>true,undefined,undefined,()=>39);
  let clears=0;
  input.clear=()=>{clears++;}; // Isolate lifecycle dispatch from reset internals.
  const dispatch=(target,type)=>{const event=new Event(type,{cancelable:true});target.dispatchEvent(event);assert.equal(event.defaultPrevented,false);};
  return run({win,doc,input,dispatch,clears:()=>clears});
 }finally{for(const [k,d] of saved)if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}
}
test('hidden document without blur invokes the same reset as blur',()=>fixture(f=>{
 f.doc.visibilityState='hidden';f.dispatch(f.doc,'visibilitychange');assert.equal(f.clears(),1);
}));
test('pagehide without blur invokes the reset path',()=>fixture(f=>{
 f.dispatch(f.win,'pagehide');assert.equal(f.clears(),1);
}));
test('visible document does not reset controls or prevent native lifecycle events',()=>fixture(f=>{
 f.dispatch(f.doc,'visibilitychange');assert.equal(f.clears(),0);
}));
test('window blur still uses the original reset path',()=>fixture(f=>{
 f.dispatch(f.win,'blur');assert.equal(f.clears(),1);
}));
