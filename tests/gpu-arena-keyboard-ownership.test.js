// tests/gpu-arena-keyboard-ownership.test.js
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
 const key=(code,{type='keydown',target,prevented=false,...fields}={})=>{
  const e=new Event(type,{cancelable:true});Object.assign(e,{code,...fields});
  if(target)Object.defineProperty(e,'target',{value:target});
  if(prevented)e.preventDefault();win.dispatchEvent(e);return e;
 };
 return {controls,key};
}
test('browser and operating system shortcuts do not become movement or combat commands',t=>{
 const {controls,key}=fixture(t);
 for(const [code,fields] of [['KeyW',{ctrlKey:true}],['KeyJ',{metaKey:true}],['KeyK',{altKey:true}]]){
  assert.equal(key(code,fields).defaultPrevented,false);assert.deepEqual(controls.sample(),neutral);
 }
});
test('composition and contenteditable keystrokes remain available to text entry',t=>{
 const {controls,key}=fixture(t);
 assert.equal(key('KeyJ',{isComposing:true}).defaultPrevented,false);
 assert.deepEqual(controls.sample(),neutral);
 const target={isContentEditable:true,matches:()=>false,closest:()=>null};
 assert.equal(key('KeyK',{target}).defaultPrevented,false);assert.deepEqual(controls.sample(),neutral);
});
test('descendants of native interactive elements retain keyboard ownership',t=>{
 const {controls,key}=fixture(t);
 const target={matches:()=>false,closest:selector=>selector.includes('button')?{}:null};
 assert.equal(key('Space',{target}).defaultPrevented,false);assert.deepEqual(controls.sample(),neutral);
});
test('a key already consumed by another handler cannot generate a second action',t=>{
 const {controls,key}=fixture(t);
 key('KeyJ',{prevented:true});assert.deepEqual(controls.sample(),neutral);
 assert.equal(key('KeyJ').defaultPrevented,true);assert.equal(controls.sample().act,'punch');
});
test('shift running, ordinary attacks and release events preserve gameplay ownership',t=>{
 const {controls,key}=fixture(t);
 key('ShiftLeft',{shiftKey:true});key('KeyD',{shiftKey:true});key('KeyJ',{shiftKey:true});
 assert.deepEqual(controls.sample(),{x:1,z:0,run:true,guard:false,act:'punch',pressId:1});
 key('KeyD',{type:'keyup',ctrlKey:true});key('ShiftLeft',{type:'keyup'});key('KeyJ',{type:'keyup'});
 assert.deepEqual(controls.sample(),neutral);
 assert.equal(key('KeyJ').defaultPrevented,true);assert.equal(controls.sample().act,'punch');
});

// Native disclosure widgets and accessible non-button controls own activation.
for(const [name,selector] of [['native summary','summary'],['ARIA button',"[role='button']"]])test(`${name} retains Space activation without a phantom jump`,t=>{
 const {controls,key}=fixture(t);
 const widget={matches:()=>false,closest:query=>query.split(',').includes(selector)?widget:null};
 const child={matches:()=>false,closest:query=>widget.closest(query)};
 assert.equal(key('Space',{target:child}).defaultPrevented,false);
 assert.deepEqual(controls.sample(),neutral);
 key('Space',{type:'keyup',target:child});
 assert.equal(key('Space').defaultPrevented,true);
 assert.deepEqual(controls.sample(),{...neutral,act:'jump',pressId:1});
});

// Composite widgets own arrow navigation; a previously admitted combat edge
// must survive unrelated widget navigation without acquiring movement.
for(const role of ['tablist','radiogroup','menu','tree','grid','toolbar'])test(`${role} retains arrow navigation without moving the wrestler`,t=>{
 const {controls,key}=fixture(t);
 const selector=`[role='${role}']`;
 const widget={matches:()=>false,closest:query=>query.split(',').includes(selector)?widget:null};
 const child={matches:()=>false,closest:query=>widget.closest(query)};
 key('KeyE');key('KeyE',{type:'keyup'});
 for(const code of ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown']){
  assert.equal(key(code,{target:child}).defaultPrevented,false,`${role}: ${code}`);
  assert.equal(controls.sample().act,code==='ArrowLeft'?'action':null);
  assert.deepEqual(controls.sample(),neutral);
  key(code,{type:'keyup',target:child});
 }
 assert.deepEqual(controls.sample(),neutral);
 assert.equal(key('ArrowRight').defaultPrevented,true);
 assert.deepEqual(controls.sample(),{...neutral,x:1});
 key('ArrowRight',{type:'keyup'});
 key('KeyK');assert.deepEqual(controls.sample(),{...neutral,act:'kick',pressId:2});
});
