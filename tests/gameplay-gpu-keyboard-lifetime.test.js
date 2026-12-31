// tests/gameplay-gpu-keyboard-lifetime.test.js
// Model trusted physical key lifetimes and capture/bubble dispatch, not native gameplay.
import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaControls} from '../src/gpu-arena-controls.js';
const neutral={x:0,z:0,run:false,guard:false,act:null};
function fixture(t){
 const saved=Object.fromEntries(['window','document','navigator'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const target=()=>{const handlers=new Map();return {addEventListener(type,fn,opts){const list=handlers.get(type)??[];list.push({fn,capture:!!opts?.capture});handlers.set(type,list);},phase(type,e,capture){for(const h of handlers.get(type)??[])if(h.capture===capture)h.fn(e);}};};
 const win=target(),doc=Object.assign(target(),{hidden:false,hasFocus:()=>true}),root=target();
 let active=true;
 for(const [k,value] of Object.entries({window:win,document:doc,navigator:{getGamepads:()=>[]}}))Object.defineProperty(globalThis,k,{configurable:true,value});
 const controls=arenaControls(root,()=>active);
 t.after(()=>{controls.dispose();for(const [k,d] of Object.entries(saved))if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];});
 const key=(code,{type='keydown',stopped=false,...fields}={})=>{const e={code,isTrusted:true,repeat:false,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},...fields};win.phase(type,e,true);if(!stopped)win.phase(type,e,false);return e;};
 return {controls,key,active:value=>{active=value;}};
}
test('ten trusted fresh action/kick downs survive missing releases without losing queued edges',t=>{
 const f=fixture(t);const expected=[];
 for(let i=0;i<10;i++){
  f.key(i%2?'KeyK':'KeyE');
  expected.push({...neutral,act:i%2?'kick':'action',pressId:i+1});
 }
 assert.deepEqual(expected.map(()=>f.controls.sample()),expected);
 assert.deepEqual(f.controls.sample(),neutral);assert.equal(f.controls.dropped,0);
});
test('a fresh trusted down consumed by a widget retires the old modifier without booking an edge',t=>{
 const f=fixture(t);f.key('KeyI');f.key('KeyW');f.key('ShiftLeft');
 assert.deepEqual(f.controls.sample(),{...neutral,z:-1,guard:true,run:true});
 for(const code of ['KeyI','KeyW','ShiftLeft'])assert.equal(f.key(code,{stopped:true}).defaultPrevented,false);
 f.key('KeyE');assert.deepEqual(f.controls.sample(),{...neutral,act:'action',pressId:1});
 assert.deepEqual(f.controls.sample(),neutral);
});
test('fresh down diverted to text entry clears old Guard ownership without consuming text',t=>{
 const f=fixture(t);f.key('KeyI');
 const target={isContentEditable:true,matches:()=>false,closest:()=>null};
 assert.equal(f.key('KeyI',{target}).defaultPrevented,false);
 f.key('KeyK');assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:1});
});
test('auto-repeat and untrusted duplicate downs never book an extra attack',t=>{
 const f=fixture(t);f.key('KeyE');f.key('KeyE',{repeat:true});f.key('KeyE',{isTrusted:false});
 assert.deepEqual(f.controls.sample(),{...neutral,act:'action',pressId:1});
 assert.deepEqual(f.controls.sample(),neutral);
 f.key('KeyE',{type:'keyup'});f.key('KeyE');
 assert.deepEqual(f.controls.sample(),{...neutral,act:'action',pressId:2});
});
test('a new physical lifetime on a closed gate cannot preserve pre-gate edges',t=>{
 const f=fixture(t);f.key('KeyE');f.active(false);f.key('KeyE',{stopped:true});f.active(true);
 assert.deepEqual(f.controls.sample(),neutral);
 f.key('KeyK');assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:2});
});
