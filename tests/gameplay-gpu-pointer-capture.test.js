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
test('unexpected capture faults remain visible without losing ten ordered action edges',t=>{
 const f=fixture(t),warn=t.mock.method(console,'warn',()=>{});
 const error=new TypeError('unexpected capture fault');
 for(let i=0;i<10;i++){
  f.down(i,i%2?'KeyK':'KeyE',()=>{throw error;});f.up(i);
 }
 assert.equal(warn.mock.callCount(),1,'repeated capture failure must not flood the console');
 assert.equal(warn.mock.calls[0].arguments[1],error,'the original fault remains observable');
 for(let i=0;i<10;i++)assert.deepEqual(f.controls.sample(),{...neutral,act:i%2?'kick':'action',pressId:i+1});
 assert.deepEqual(f.controls.sample(),neutral);assert.equal(f.controls.dropped,0);
});
test('expected capture failures do not consume the diagnostic budget for an unexpected fault',t=>{
 const f=fixture(t),warn=t.mock.method(console,'warn',()=>{});
 f.down(1,'KeyW',inactive);
 f.down(2,'KeyI',()=>{throw new DOMException('capture unavailable','InvalidStateError');});
 assert.deepEqual(f.controls.sample(),{...neutral,guard:true});f.up(2);
 assert.equal(warn.mock.callCount(),0);
 const error=new TypeError('unexpected capture fault');
 f.down(3,'KeyK',()=>{throw error;});f.up(3);
 assert.equal(warn.mock.callCount(),1);assert.equal(warn.mock.calls[0].arguments[1],error);
 assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:1});assert.deepEqual(f.controls.sample(),neutral);
});
