// tests/gpu-arena-pointer-ownership.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaControls} from '../src/gpu-arena-controls.js';

const neutral={x:0,z:0,run:false,guard:false,act:null};
function fixture(t){
 const saved=Object.fromEntries(['window','document','navigator'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const win=new EventTarget(),doc=new EventTarget(),root=new EventTarget();
 doc.hidden=false;doc.hasFocus=()=>true;
 for(const [k,value] of Object.entries({window:win,document:doc,navigator:{getGamepads:()=>[]}}))Object.defineProperty(globalThis,k,{configurable:true,value});
 const controls=arenaControls(root,()=>true);
 t.after(()=>{controls.dispose();for(const [k,descriptor] of Object.entries(saved)){
  if(descriptor)Object.defineProperty(globalThis,k,descriptor);else delete globalThis[k];
 }});
 function pointer(code,{type='pointerdown',id=1,button=0,prevented=false,outside=false,capture=true,...fields}={}){
  const target={dataset:{control:code}};
  if(capture)target.setPointerCapture=()=>{};
  const event=new Event(type,{cancelable:true});
  Object.assign(event,{pointerId:id,button,...fields});
  Object.defineProperty(event,'target',{value:{closest:()=>target}});
  if(prevented)event.preventDefault();
  (outside?win:root).dispatchEvent(event);return event;
 }
 return {controls,pointer};
}
test('secondary mouse and pen buttons do not consume input or emit combat',t=>{
 const {controls,pointer}=fixture(t);
 for(const button of [1,2,5]){
  assert.equal(pointer('KeyJ',{button}).defaultPrevented,false);
  assert.deepEqual(controls.sample(),neutral);
 }
 assert.equal(pointer('KeyJ').defaultPrevented,true);assert.equal(controls.sample().act,'punch');
});
test('a pointer already consumed by another handler does not create combat',t=>{
 const {controls,pointer}=fixture(t);
 pointer('KeyK',{prevented:true});assert.deepEqual(controls.sample(),neutral);
 pointer('KeyK');assert.equal(controls.sample().act,'kick');
});
test('release outside the control root neutralizes uncaptured movement and permits reentry',t=>{
 const {controls,pointer}=fixture(t);
 pointer('KeyW',{capture:false});assert.equal(controls.sample().z,-1);
 pointer('KeyW',{type:'pointerup',outside:true});assert.deepEqual(controls.sample(),neutral);
 pointer('KeyD',{capture:false});assert.equal(controls.sample().x,1);
 pointer('KeyD',{type:'pointercancel',outside:true});assert.deepEqual(controls.sample(),neutral);
});
test('independent touch contacts remain valid, and canceling one leaves the other held',t=>{
 const {controls,pointer}=fixture(t);
 pointer('KeyW',{id:1,pointerType:'touch',isPrimary:true});
 pointer('KeyD',{id:2,pointerType:'touch',isPrimary:false});
 assert.deepEqual(controls.sample(),{...neutral,x:1/Math.hypot(1,1),z:-1/Math.hypot(1,1)});
 pointer('KeyW',{id:1,type:'pointercancel'});assert.deepEqual(controls.sample(),{...neutral,x:1});
 pointer('KeyD',{id:2,type:'pointerup'});assert.deepEqual(controls.sample(),neutral);
});
