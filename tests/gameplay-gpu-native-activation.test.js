// tests/gameplay-gpu-native-activation.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaControls} from '../src/gpu-arena-controls.js';

function fixture(t){
 const saved=Object.fromEntries(['window','document','navigator'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const listeners=()=>{const handlers=new Map();return {addEventListener(type,fn){const list=handlers.get(type)??[];list.push(fn);handlers.set(type,list);},emit(type,fields){const event={defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},...fields};for(const fn of handlers.get(type)??[])fn(event);return event;}};};
 const win=listeners(),doc=Object.assign(listeners(),{hidden:false,hasFocus:()=>true}),root=listeners();
 const buttons=new Set();root.contains=btn=>buttons.has(btn);
 const button=code=>{const btn={dataset:{control:code},matches:s=>s==='button',closest:s=>s==='button'||s==='button[data-control]'?btn:null,setPointerCapture(){}};buttons.add(btn);return btn;};
 let active=true;
 for(const [k,value] of Object.entries({window:win,document:doc,navigator:{getGamepads:()=>[]}}))Object.defineProperty(globalThis,k,{configurable:true,value});
 const controls=arenaControls(root,()=>active);
 t.after(()=>{controls.dispose();for(const [k,d] of Object.entries(saved))if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];});
 const click=(target,extra={})=>root.emit('click',{target,isTrusted:true,detail:0,...extra});
 return {controls,button,click,root,win,active:value=>{active=value;}};
}
const neutral={x:0,z:0,run:false,guard:false,act:null};
test('ten native action button activations reserve exactly ten ordered edges',t=>{
 const f=fixture(t),action=f.button('KeyE'),kick=f.button('KeyK');
 for(let i=0;i<10;i++)assert.equal(f.click(i%2?kick:action).defaultPrevented,false);
 for(let i=0;i<10;i++)assert.deepEqual(f.controls.sample(),{...neutral,act:i%2?'kick':'action',pressId:i+1});
 assert.deepEqual(f.controls.sample(),neutral);assert.equal(f.controls.dropped,0);
});
test('pointer compatibility click cannot duplicate its physical press',t=>{
 const f=fixture(t),btn=f.button('KeyJ');
 f.root.emit('pointerdown',{target:btn,pointerId:1,button:0});f.root.emit('pointerup',{pointerId:1});f.click(btn,{detail:1});
 assert.deepEqual(f.controls.sample(),{...neutral,act:'punch',pressId:1});assert.deepEqual(f.controls.sample(),neutral);
});
test('repeat Enter on actionable arena buttons does not mint extra native clicks',t=>{
 const f=fixture(t),btn=f.button('KeyK');
 assert.equal(f.win.emit('keydown',{target:btn,code:'Enter',repeat:false}).defaultPrevented,false);
 assert.equal(f.win.emit('keydown',{target:btn,code:'Enter',repeat:true}).defaultPrevented,true);
 assert.equal(f.win.emit('keydown',{target:btn,code:'Enter',repeat:true,ctrlKey:true}).defaultPrevented,false);
});
test('native activation obeys gates and rejects synthetic, unrelated and nonaction clicks',t=>{
 const f=fixture(t),action=f.button('KeyE'),move=f.button('KeyW'),outside={dataset:{control:'KeyK'},closest(){return this;}};
 f.click(action,{isTrusted:false});f.click(action,{defaultPrevented:true});f.click(move);f.click(outside);
 f.active(false);f.click(action);f.active(true);assert.deepEqual(f.controls.sample(),neutral);
 f.click(action);assert.deepEqual(f.controls.sample(),{...neutral,act:'action',pressId:1});
});
