// tests/gameplay-gpu-pointer-capture.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaControls} from '../src/gpu-arena-controls.js';

// Synchronous event double exposes handler failures without process-level rethrows.
function fixture(t){
 const saved=Object.fromEntries(['window','document','navigator'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const target=()=>{const handlers=new Map();return {addEventListener(name,fn){const list=handlers.get(name)??[];list.push(fn);handlers.set(name,list);},emit(name,event){for(const fn of handlers.get(name)??[])fn(event);}};};
 const win=target(),doc=Object.assign(target(),{hidden:false,hasFocus:()=>true}),root=target();
 for(const [k,value] of Object.entries({window:win,document:doc,navigator:{getGamepads:()=>[]}}))Object.defineProperty(globalThis,k,{configurable:true,value});
 const controls=arenaControls(root,()=>true);
 t.after(()=>{controls.dispose();for(const [k,d] of Object.entries(saved))if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];});
 const down=(pointerId,code,capture)=>root.emit('pointerdown',{pointerId,button:0,preventDefault(){},target:{closest:()=>({dataset:{control:code},setPointerCapture:capture})}});
 const up=pointerId=>win.emit('pointerup',{pointerId});
 return {controls,down,up};
}
const inactive=()=>{throw new DOMException('Pointer is no longer active','NotFoundError');};
const neutral={x:0,z:0,run:false,guard:false,act:null};
test('a valid action down survives inactive-pointer capture and the pointer can be reused',t=>{
 const f=fixture(t);f.down(7,'KeyE',inactive);
 assert.deepEqual(f.controls.sample(),{...neutral,act:'action',pressId:1});
 f.down(7,'KeyK',()=>{});f.up(7);
 assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:2});
 assert.deepEqual(f.controls.sample(),neutral);assert.equal(f.controls.dropped,0);
});
test('inactive-pointer capture cannot strand directional or guard holds',t=>{
 const f=fixture(t);f.down(1,'KeyW',inactive);f.down(2,'KeyI',inactive);
 assert.deepEqual(f.controls.sample(),neutral);
 f.down(1,'KeyW',()=>{});assert.equal(f.controls.sample().z,-1);f.up(1);
 assert.deepEqual(f.controls.sample(),neutral);
});
test('ordinary capture and absent capture retain independent holds until window release',t=>{
 const f=fixture(t);f.down(1,'KeyW',()=>{});f.down(2,'KeyI');f.down(3,'KeyJ');
 assert.deepEqual(f.controls.sample(),{x:0,z:-1,run:false,guard:true,act:'punch',pressId:1});
 f.up(1);f.up(2);f.up(3);assert.deepEqual(f.controls.sample(),neutral);
});
test('unrelated capture exceptions remain visible',t=>{
 const f=fixture(t);assert.throws(()=>f.down(1,'KeyE',()=>{throw new TypeError('unexpected capture fault');}),/unexpected capture fault/);
 assert.deepEqual(f.controls.sample(),neutral);
});
