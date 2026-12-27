// tests/gameplay-gpu-lost-capture.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaControls} from '../src/gpu-arena-controls.js';

function fixture(t){
 const saved=Object.fromEntries(['window','document','navigator'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const target=()=>{const handlers=new Map();return {addEventListener(type,fn,opts){const list=handlers.get(type)??[];list.push({fn,capture:!!opts?.capture});handlers.set(type,list);},phase(type,e,capture){for(const h of handlers.get(type)??[])if(h.capture===capture)h.fn(e);}};};
 const win=target(),doc=Object.assign(target(),{hidden:false,hasFocus:()=>true}),root=target();
 let active=true;
 for(const [k,value] of Object.entries({window:win,document:doc,navigator:{getGamepads:()=>[]}}))Object.defineProperty(globalThis,k,{configurable:true,value});
 const controls=arenaControls(root,()=>active);
 t.after(()=>{controls.dispose();for(const [k,d] of Object.entries(saved))if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];});
 const down=(pointerId,code)=>root.phase('pointerdown',{pointerId,button:0,preventDefault(){},target:{closest:()=>({dataset:{control:code},setPointerCapture(){}})}},false);
 const lost=(pointerId,removed=false)=>{const e={pointerId,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;}};win.phase('lostpointercapture',e,true);if(!removed)root.phase('lostpointercapture',e,true);return e;};
 return {controls,down,lost,active:value=>{active=value;}};
}
const neutral={x:0,z:0,run:false,guard:false,act:null};
test('capture loss consumed by a descendant releases only the affected pointer',t=>{
 const f=fixture(t);f.down(1,'KeyW');f.down(2,'KeyI');
 assert.deepEqual(f.controls.sample(),{...neutral,z:-1,guard:true});
 assert.equal(f.lost(1).defaultPrevented,false);
 assert.deepEqual(f.controls.sample(),{...neutral,guard:true});
 f.lost(2);assert.deepEqual(f.controls.sample(),neutral);
});
test('capture loss retargeted outside root clears a removed control hold',t=>{
 const f=fixture(t);f.down(1,'ShiftLeft');assert.equal(f.controls.sample().run,true);
 f.lost(1,true);assert.deepEqual(f.controls.sample(),neutral);
});
test('capture loss preserves queued action and permits next pointer edge',t=>{
 const f=fixture(t);f.down(1,'KeyE');f.lost(1);f.down(1,'KeyK');f.lost(1);
 assert.deepEqual(f.controls.sample(),{...neutral,act:'action',pressId:1});
 assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:2});
 assert.deepEqual(f.controls.sample(),neutral);assert.equal(f.controls.dropped,0);
});
test('capture loss while gate closed invalidates old inputs before reopening',t=>{
 const f=fixture(t);f.down(1,'KeyW');f.down(2,'KeyE');f.active(false);f.lost(1,true);f.active(true);
 assert.deepEqual(f.controls.sample(),neutral);
 f.down(2,'KeyK');assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:2});
});
