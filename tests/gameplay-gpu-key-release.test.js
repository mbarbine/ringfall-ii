// tests/gameplay-gpu-key-release.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaControls} from '../src/gpu-arena-controls.js';

// Model the window capture/target/bubble order, including a target that stops release propagation.
function fixture(t){
 const saved=Object.fromEntries(['window','document','navigator'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const target=()=>{const handlers=new Map();return {addEventListener(type,fn,opts){const list=handlers.get(type)??[];list.push({fn,capture:!!opts?.capture});handlers.set(type,list);},phase(type,e,capture){for(const h of handlers.get(type)??[])if(h.capture===capture)h.fn(e);}};};
 const win=target(),doc=Object.assign(target(),{hidden:false,hasFocus:()=>true}),root=target();
 let active=true;
 for(const [k,value] of Object.entries({window:win,document:doc,navigator:{getGamepads:()=>[]}}))Object.defineProperty(globalThis,k,{configurable:true,value});
 const controls=arenaControls(root,()=>active);
 t.after(()=>{controls.dispose();for(const [k,d] of Object.entries(saved))if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];});
 const key=(type,code,stopped=false)=>{const e={code,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;}};win.phase(type,e,true);if(!stopped)win.phase(type,e,false);return e;};
 return {controls,key,active:value=>{active=value;}};
}
const neutral={x:0,z:0,run:false,guard:false,act:null};
test('consumed release clears movement, guard and run without consuming browser input',t=>{
 const f=fixture(t);for(const code of ['KeyW','KeyI','ShiftLeft'])f.key('keydown',code);
 assert.deepEqual(f.controls.sample(),{...neutral,z:-1,guard:true,run:true});
 for(const code of ['KeyW','KeyI','ShiftLeft'])assert.equal(f.key('keyup',code,true).defaultPrevented,false);
 assert.deepEqual(f.controls.sample(),neutral);
});
test('ten deliberate strikes remain distinct when a descendant consumes releases',t=>{
 const f=fixture(t);const expected=[];
 for(let i=0;i<10;i++){
  const code=i%2?'KeyK':'KeyE',act=i%2?'kick':'action';
  f.key('keydown',code);assert.equal(f.key('keyup',code,true).defaultPrevented,false);
  expected.push({...neutral,act,pressId:i+1});
 }
 assert.deepEqual(expected.map(()=>f.controls.sample()),expected);
 assert.deepEqual(f.controls.sample(),neutral);assert.equal(f.controls.dropped,0);
});
test('consumed release observes closed gate without admitting new keyboard input',t=>{
 const f=fixture(t);f.key('keydown','KeyW');f.key('keydown','KeyE');f.active(false);
 assert.equal(f.key('keyup','KeyW',true).defaultPrevented,false);f.active(true);
 assert.deepEqual(f.controls.sample(),neutral);
 f.key('keydown','KeyK');assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:2});
});
test('descendant-consumed keydown still cannot enter combat',t=>{
 const f=fixture(t);assert.equal(f.key('keydown','KeyE',true).defaultPrevented,false);
 f.key('keyup','KeyE',true);assert.deepEqual(f.controls.sample(),neutral);
});
