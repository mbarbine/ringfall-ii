// tests/gameplay-gpu-gate-boundary.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaControls} from '../src/gpu-arena-controls.js';

const neutral={x:0,z:0,run:false,guard:false,act:null};
function fixture(t){
 const saved=Object.fromEntries(['window','document','navigator'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const win=new EventTarget(),doc=new EventTarget(),root=new EventTarget();
 let active=true,pads=[],polls=0;
 doc.hidden=false;doc.hasFocus=()=>true;
 for(const [k,value] of Object.entries({window:win,document:doc,navigator:{getGamepads(){polls++;return pads;}}}))Object.defineProperty(globalThis,k,{configurable:true,value});
 const controls=arenaControls(root,()=>active);
 t.after(()=>{controls.dispose();for(const [k,d] of Object.entries(saved))if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];});
 const emit=(target,type,fields)=>{const e=new Event(type,{cancelable:true});Object.assign(e,fields);target.dispatchEvent(e);return e;};
 const key=(type,code)=>emit(win,type,{code});
 const pointer=(type,id,code,target=root)=>{const e=new Event(type,{cancelable:true});Object.defineProperties(e,{pointerId:{value:id},target:{value:{closest:()=>({dataset:{control:code},setPointerCapture(){}})}}});target.dispatchEvent(e);return e;};
 return {controls,key,pointer,active:value=>{active=value;},pads:value=>{pads=value;},polls:()=>polls,win};
}
const pad=buttons=>({id:'controller',index:0,connected:true,axes:[0,0],buttons:Array.from({length:16},(_,i)=>({pressed:buttons.includes(i)}))});
for(const [label,closedEvent] of [
 ['keyboard down',f=>f.key('keydown','KeyK')],
 ['keyboard up',f=>f.key('keyup','KeyW')],
 ['pointer down',f=>f.pointer('pointerdown',2,'KeyK')],
 ['window pointer up',f=>f.pointer('pointerup',1,'KeyI',f.win)],
 ['root pointer cancellation',f=>f.pointer('pointercancel',1,'KeyI')]
])test(`observed closed gate on ${label} invalidates pre-gate actions and holds before reopening`,t=>{
 const f=fixture(t);f.pads([pad([])]);f.controls.sample();
 f.key('keydown','KeyW');f.key('keydown','KeyE');f.pointer('pointerdown',1,'KeyI');
 f.active(false);f.pads([pad([0])]);const before=f.polls();
 assert.equal(closedEvent(f).defaultPrevented,false,'closed gate must not consume browser input');
 assert.equal(f.polls(),before,'closed gate must not read gamepad state');
 f.active(true);
 assert.deepEqual(f.controls.sample(),neutral,'pre-gate action/holds and inherited pad action must not cross the gate');
 f.key('keyup','KeyE');f.key('keydown','KeyE');f.key('keyup','KeyE');
 assert.deepEqual(f.controls.sample(),{...neutral,act:'action',pressId:2});
 f.pads([pad([])]);assert.deepEqual(f.controls.sample(),neutral);
 f.pads([pad([0])]);assert.deepEqual(f.controls.sample(),{...neutral,act:'punch',pressId:3});
 assert.deepEqual(f.controls.sample(),neutral);assert.equal(f.controls.dropped,0);
});
test('active release preserves a queued physical action and clears only its continuous hold',t=>{
 const f=fixture(t);f.key('keydown','KeyW');f.key('keydown','KeyE');f.key('keyup','KeyW');f.key('keyup','KeyE');
 assert.deepEqual(f.controls.sample(),{...neutral,z:-1,act:'action',pressId:1});
 assert.deepEqual(f.controls.sample(),neutral);
});
