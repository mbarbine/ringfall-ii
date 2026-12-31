// tests/gameplay-gpu-pad-partial-observation.test.js
// Exercise the production control adapter with staged device observations.
import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaControls} from '../src/gpu-arena-controls.js';
const neutral={x:0,z:0,run:false,guard:false,act:null};
const pad=(pressed=[],missing=[],id='controller')=>({id,index:0,connected:true,axes:[0,0],buttons:Array.from({length:16},(_,i)=>missing.includes(i)?undefined:{pressed:pressed.includes(i)})});
function fixture(t){
 const win=new EventTarget(),doc=new EventTarget(),root=new EventTarget();
 doc.hidden=false;doc.hasFocus=()=>true;
 let selected;
 const saved=Object.fromEntries(['window','document','navigator'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
 for(const [key,value] of Object.entries({window:win,document:doc,navigator:{getGamepads:()=>[selected]}}))Object.defineProperty(globalThis,key,{configurable:true,value});
 const controls=arenaControls(root,()=>true);
 t.after(()=>{controls.dispose();for(const [key,descriptor] of Object.entries(saved)){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}});
 function key(code){for(const type of ['keydown','keyup'])win.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),{code}));}
 function pointer(code){const button={dataset:{control:code},setPointerCapture(){}};const e=new Event('pointerdown',{cancelable:true});Object.defineProperties(e,{pointerId:{value:1},target:{value:{closest:()=>button}}});root.dispatchEvent(e);win.dispatchEvent(Object.assign(new Event('pointerup'),{pointerId:1}));}
 return {controls,key,pointer,select:value=>{selected=value;}};
}
for(const edge of ['key','pointer'])test(`${edge}: incomplete selected-pad observation cannot rearm a held kick or consume another physical edge`,t=>{
 const f=fixture(t);f.select(pad());assert.deepEqual(f.controls.sample(),neutral);
 f.select(pad([1]));assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:1});
 f.select(pad([], [1]));f[edge]('KeyE');assert.deepEqual(f.controls.sample(),{...neutral,act:'action',pressId:2});
 f.select(pad([1]));assert.deepEqual(f.controls.sample(),neutral);
 f.select(pad());assert.deepEqual(f.controls.sample(),neutral);
 f.select(pad([1]));assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:3});
});
for(const edge of ['key','pointer'])test(`${edge}: unknown button in a new selection needs an observed release before claiming a press`,t=>{
 const f=fixture(t);f.select(pad());f.controls.sample();
 f.select(pad([], [1],'replacement'));f[edge]('KeyE');
 f.select(pad([1],[],'replacement'));assert.deepEqual(f.controls.sample(),{...neutral,act:'action',pressId:1});assert.deepEqual(f.controls.sample(),neutral);
 f.select(pad([],[],'replacement'));f.controls.sample();f.select(pad([1],[],'replacement'));
 assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:2});
});
test('a missing axes/buttons page cannot throw or strand an already captured keyboard action',t=>{
 const f=fixture(t);f.select(pad());f.controls.sample();f.key('KeyE');
 f.select({id:'controller',index:0,connected:true});
 assert.deepEqual(f.controls.sample(),{...neutral,act:'action',pressId:1});
 assert.deepEqual(f.controls.sample(),neutral);
 f.select(pad([1]));assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:2});
});
test('ten known action/kick edges keep order across incomplete observations without extra starts',t=>{
 const f=fixture(t);f.select(pad());f.controls.sample();const actual=[];
 for(let i=0;i<5;i++){
  f.select(pad([], [1]));f.key('KeyE');
  f.select(pad([1]));actual.push(f.controls.sample(),f.controls.sample());
  f.select(pad([], [1]));assert.deepEqual(f.controls.sample(),neutral);
  f.select(pad([1]));assert.deepEqual(f.controls.sample(),neutral);
  f.select(pad());assert.deepEqual(f.controls.sample(),neutral);
 }
 assert.deepEqual(actual,Array.from({length:10},(_,i)=>({...neutral,act:i%2?'kick':'action',pressId:i+1})));assert.equal(f.controls.dropped,0);
});
