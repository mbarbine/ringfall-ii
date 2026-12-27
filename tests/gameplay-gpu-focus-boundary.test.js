// tests/gameplay-gpu-focus-boundary.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaControls} from '../src/gpu-arena-controls.js';

function fixture(t){
 const saved=Object.fromEntries(['window','document','navigator'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const win=new EventTarget(),doc=new EventTarget(),root=new EventTarget();
 doc.hidden=false;doc.hasFocus=()=>true;
 const control={};root.contains=node=>node===control;
 for(const [k,value] of Object.entries({window:win,document:doc,navigator:{getGamepads:()=>[]}}))Object.defineProperty(globalThis,k,{configurable:true,value});
 const controls=arenaControls(root,()=>true);
 t.after(()=>{controls.dispose();for(const [k,d] of Object.entries(saved))if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];});
 const key=(type,code,target,fields={})=>{const e=new Event(type,{cancelable:true});Object.defineProperty(e,'target',{value:target});Object.assign(e,{code,...fields});win.dispatchEvent(e);return e;};
 const target=(kind)=>({isContentEditable:kind==='editable',matches:selector=>kind==='arena'||kind==='outside'?selector.split(',').includes('button'):kind==='input'?selector.includes('input'):kind==='role'?selector.includes("[role='textbox']"):false,closest(selector){if(kind==='arena'&&selector.includes('button[data-control]'))return control;if(this.matches(selector))return this;return null;}});
 return {controls,key,target};
}
const neutral={x:0,z:0,run:false,guard:false,act:null};
test('focused arena control admits ten deliberate action/kick letters in order',t=>{
 const f=fixture(t),target=f.target('arena');
 for(let i=0;i<10;i++){const code=i%2?'KeyK':'KeyE';assert.equal(f.key('keydown',code,target).defaultPrevented,true);f.key('keyup',code,target);}
 for(let i=0;i<10;i++)assert.deepEqual(f.controls.sample(),{...neutral,act:i%2?'kick':'action',pressId:i+1});
 assert.deepEqual(f.controls.sample(),neutral);assert.equal(f.controls.dropped,0);
});
test('focused arena control admits steering, guard and run without native Space/Enter interception',t=>{
 const f=fixture(t),target=f.target('arena');
 for(const code of ['KeyW','KeyI','ShiftLeft'])assert.equal(f.key('keydown',code,target).defaultPrevented,true);
 assert.deepEqual(f.controls.sample(),{...neutral,z:-1,guard:true,run:true});
 for(const code of ['Space','Enter'])assert.equal(f.key('keydown',code,target).defaultPrevented,false);
 for(const code of ['KeyW','KeyI','ShiftLeft'])f.key('keyup',code,target);
 assert.deepEqual(f.controls.sample(),neutral);
});
test('unrelated buttons, text widgets and shortcuts retain input ownership',t=>{
 const f=fixture(t);
 for(const kind of ['outside','input','editable','role']){const target=f.target(kind);assert.equal(f.key('keydown','KeyE',target).defaultPrevented,false);f.key('keyup','KeyE',target);}
 const target=f.target('arena');
 for(const fields of [{ctrlKey:true},{metaKey:true},{altKey:true},{isComposing:true}]){assert.equal(f.key('keydown','KeyE',target,fields).defaultPrevented,false);f.key('keyup','KeyE',target);}
 assert.deepEqual(f.controls.sample(),neutral);
});
