// tests/gameplay-gpu-connection-boundary.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaControls} from '../src/gpu-arena-controls.js';

const neutral={x:0,z:0,run:false,guard:false,act:null};
const pad=(id,index=0,buttons=[])=>({id,index,connected:true,axes:[0,0],buttons:Array.from({length:16},(_,i)=>({pressed:buttons.includes(i)}))});
function fixture(t){
 const saved=Object.fromEntries(['window','document','navigator'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const win=new EventTarget(),doc=new EventTarget(),root=new EventTarget();
 let active=true,pads=[];
 doc.hidden=false;doc.hasFocus=()=>true;
 for(const [k,value] of Object.entries({window:win,document:doc,navigator:{getGamepads:()=>pads}}))Object.defineProperty(globalThis,k,{configurable:true,value});
 const controls=arenaControls(root,()=>active);
 t.after(()=>{controls.dispose();for(const [k,d] of Object.entries(saved))if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];});
 const emit=(type,fields)=>{const e=new Event(type,{cancelable:true});Object.assign(e,fields);win.dispatchEvent(e);};
 return {controls,key:code=>emit('keydown',{code}),active:value=>{active=value;},pads:value=>{pads=value;},connect:gamepad=>emit('gamepadconnected',{gamepad})};
}
test('closed gate observed by controller connection clears pre-gate digital input',t=>{
 const f=fixture(t);f.key('KeyW');f.key('KeyE');f.active(false);
 const a=pad('a');f.pads([a]);f.connect(a);f.active(true);
 assert.deepEqual(f.controls.sample(),neutral);
 f.key('KeyK');assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:2});
});
test('connection into the selected slot ends old pad ownership before sampling',t=>{
 const f=fixture(t);f.pads([pad('a')]);f.controls.sample();
 const replacement=pad('a',0,[0]);f.pads([replacement]);f.connect(replacement);
 assert.deepEqual(f.controls.sample(),neutral,'held button on new connection is not a new press');
 f.pads([pad('a')]);assert.deepEqual(f.controls.sample(),neutral);
 f.pads([pad('a',0,[0])]);assert.deepEqual(f.controls.sample(),{...neutral,act:'punch',pressId:1});
});
test('connection in an unrelated slot preserves existing pad action ownership',t=>{
 const f=fixture(t);f.pads([pad('a')]);f.controls.sample();
 const other=pad('b',1);f.pads([pad('a',0,[0]),other]);f.connect(other);
 assert.deepEqual(f.controls.sample(),{...neutral,act:'punch',pressId:1});
 assert.deepEqual(f.controls.sample(),neutral);
});
test('a newly selected lower slot ends old ownership even when removed before the next poll',t=>{
 const f=fixture(t);const old=pad('old',1);f.pads([null,old]);f.controls.sample();
 const next=pad('next',0);f.pads([next,old]);f.connect(next);
 f.pads([null,pad('old',1,[0])]);
 assert.deepEqual(f.controls.sample(),neutral,'held action must rearm after observed selection change');
 f.pads([null,old]);assert.deepEqual(f.controls.sample(),neutral);
 f.pads([null,pad('old',1,[0])]);assert.deepEqual(f.controls.sample(),{...neutral,act:'punch',pressId:1});
 assert.deepEqual(f.controls.sample(),neutral);
});
test('connection observation does not consume a legitimate existing pad edge or queued keyboard action',t=>{
 const f=fixture(t);const old=pad('old',0);f.pads([old]);f.controls.sample();
 f.key('KeyE');const other=pad('other',1);f.pads([pad('old',0,[1]),other]);f.connect(other);
 assert.deepEqual(f.controls.sample(),{...neutral,act:'action',pressId:1});
 assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:2});
 assert.deepEqual(f.controls.sample(),neutral);
});
