// tests/gameplay-gpu-pointer-chord.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaControls} from '../src/gpu-arena-controls.js';

const neutral={x:0,z:0,run:false,guard:false,act:null};
function fixture(t){
 const saved=Object.fromEntries(['window','document','navigator'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const win=new EventTarget(),doc=new EventTarget(),root=new EventTarget();
 doc.hidden=false;doc.hasFocus=()=>true;root.contains=()=>true;
 for(const [k,value] of Object.entries({window:win,document:doc,navigator:{getGamepads:()=>[]}}))Object.defineProperty(globalThis,k,{configurable:true,value});
 const controls=arenaControls(root,()=>true);
 t.after(()=>{controls.dispose();for(const [k,d] of Object.entries(saved))if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];});
 function pointer(code,{type='pointerdown',id=1,kind='mouse',button=0,buttons=1}={}){
  const event=new Event(type,{cancelable:true});
  Object.assign(event,{pointerId:id,pointerType:kind,button,buttons});
  Object.defineProperty(event,'target',{value:{closest:()=>({dataset:{control:code},setPointerCapture(){}})}});
  (type==='pointerdown'?root:win).dispatchEvent(event);return event;
 }
 function click(code,{kind='',detail=0,trusted=true}={}){
  const event=new Event('click',{cancelable:true});
  Object.assign(event,{pointerType:kind,detail});
  Object.defineProperty(event,'isTrusted',{value:trusted});
  Object.defineProperty(event,'target',{value:{closest:()=>({dataset:{control:code}})}});
  root.dispatchEvent(event);
 }
 return {controls,pointer,click};
}
for(const kind of ['mouse','pen'])test(`${kind} primary release cancels movement and guard during a chord`,t=>{
 const {controls,pointer}=fixture(t);
 for(const [code,expected] of [['KeyW',{z:-1}],['KeyI',{guard:true}],['ShiftLeft',{run:true}]]){
  pointer(code,{kind});assert.deepEqual(controls.sample(),{...neutral,...expected});
  pointer(code,{kind,type:'pointermove',button:2,buttons:3});assert.deepEqual(controls.sample(),{...neutral,...expected});
  const release=pointer(code,{kind,type:'pointermove',buttons:2});
  assert.equal(release.defaultPrevented,false);assert.deepEqual(controls.sample(),neutral);
  pointer(code,{kind,type:'pointermove',button:-1,buttons:2});assert.deepEqual(controls.sample(),neutral);
  pointer(code,{kind,type:'pointerup',button:2,buttons:0});assert.deepEqual(controls.sample(),neutral);
  pointer(code,{kind});assert.deepEqual(controls.sample(),{...neutral,...expected});
  pointer(code,{kind,type:'pointerup',buttons:0});assert.deepEqual(controls.sample(),neutral);
 }
});
test('chord release preserves other touch ownership and the captured action modifier',t=>{
 const {controls,pointer}=fixture(t);
 pointer('KeyW',{id:2,kind:'touch'});pointer('KeyI',{kind:'pen'});
 pointer('KeyE',{id:3,kind:'touch'});
 pointer('KeyI',{kind:'pen',type:'pointermove',buttons:2});
 assert.deepEqual(controls.sample(),{...neutral,z:-1,guard:true,act:'action',pressId:1});
 assert.deepEqual(controls.sample(),{...neutral,z:-1});
 pointer('KeyW',{id:2,kind:'touch',type:'pointermove',buttons:0});assert.equal(controls.sample().z,-1);
 pointer('KeyW',{id:2,kind:'touch',type:'pointercancel',buttons:0});assert.deepEqual(controls.sample(),neutral);
});
test('ten eligible action and kick downs retain exactly ten ordered input edges',t=>{
 const {controls,pointer}=fixture(t);
 const actions=Array.from({length:10},(_,i)=>i%2?'kick':'action');
 for(const [i,act] of actions.entries()){
  const kind=i%2?'pen':'mouse',code=act==='kick'?'KeyK':'KeyE';
  pointer(code,{kind});pointer(code,{kind,type:'pointermove',buttons:3,button:2});
  pointer(code,{kind,type:'pointermove',buttons:2});
  pointer(code,{kind,type:'pointerup',buttons:0,button:2});
 }
 assert.deepEqual(actions.map(()=>controls.sample()),actions.map((act,i)=>({...neutral,act,pressId:i+1})));
 assert.deepEqual(controls.sample(),neutral);assert.equal(controls.dropped,0);
});
test('touch compatibility clicks with detail zero cannot duplicate a captured action',t=>{
 const {controls,pointer,click}=fixture(t);
 pointer('KeyE',{kind:'touch'});pointer('KeyE',{kind:'touch',type:'pointerup',buttons:0});
 click('KeyE',{kind:'touch'});
 assert.deepEqual(controls.sample(),{...neutral,act:'action',pressId:1});
 assert.deepEqual(controls.sample(),neutral);
 click('KeyK',{kind:'pen'});click('KeyK',{kind:'mouse'});click('KeyK',{trusted:false});
 assert.deepEqual(controls.sample(),neutral);
 click('KeyK');assert.deepEqual(controls.sample(),{...neutral,act:'kick',pressId:2});
 assert.deepEqual(controls.sample(),neutral);
});

for(const kind of ['mouse','pen'])test(`${kind} reentry without primary contact releases stale ownership before movement`,t=>{
 const {controls,pointer}=fixture(t);
 for(const [code,expected] of [['KeyW',{z:-1}],['KeyI',{guard:true}],['ShiftLeft',{run:true}]]){
  pointer(code,{kind});assert.deepEqual(controls.sample(),{...neutral,...expected});
  pointer(code,{kind,type:'pointerover',button:-1,buttons:1});assert.deepEqual(controls.sample(),{...neutral,...expected});
  const reentry=pointer(code,{kind,type:'pointerover',button:-1,buttons:0});
  assert.equal(reentry.defaultPrevented,false);assert.deepEqual(controls.sample(),neutral);
  pointer(code,{kind});assert.deepEqual(controls.sample(),{...neutral,...expected});
  pointer(code,{kind,type:'pointerup',buttons:0});assert.deepEqual(controls.sample(),neutral);
 }
});
test('pointer reentry preserves independent touch holds and captured action order',t=>{
 const {controls,pointer}=fixture(t);
 pointer('KeyW',{id:2,kind:'touch'});pointer('KeyI',{kind:'mouse'});
 pointer('KeyE',{id:3,kind:'touch'});
 pointer('KeyI',{kind:'mouse',type:'pointerover',id:7,buttons:0});assert.equal(controls.sample().guard,true);
 pointer('KeyK',{id:4,kind:'touch'});
 pointer('KeyI',{kind:'mouse',type:'pointerover',buttons:2});
 assert.deepEqual(controls.sample(),{...neutral,z:-1,guard:true,act:'kick',pressId:2});
 assert.deepEqual(controls.sample(),{...neutral,z:-1});
 pointer('KeyW',{id:2,kind:'touch',type:'pointerover',buttons:0});assert.equal(controls.sample().z,-1);
 pointer('KeyW',{id:2,kind:'touch',type:'pointerup',buttons:0});assert.deepEqual(controls.sample(),neutral);
 assert.equal(controls.dropped,0);
});
