// tests/gpu-arena-pad-observed-epoch.test.js
// Observing a selected controller through a keyboard/pointer edge establishes
// its held-button baseline without claiming any controller action.
import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaControls} from '../src/gpu-arena-controls.js';
const neutral={x:0,z:0,run:false,guard:false,act:null};
const pad=(id,buttons=[])=>({index:0,id,connected:true,axes:[0,0],buttons:Array.from({length:16},(_,i)=>({pressed:buttons.includes(i)}))});
function fixture(t){
 const saved=Object.fromEntries(['window','document','navigator'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const win=new EventTarget(),doc=new EventTarget(),root=new EventTarget();
 doc.hidden=false;doc.hasFocus=()=>true;let pads=[];
 for(const [k,value] of Object.entries({window:win,document:doc,navigator:{getGamepads:()=>pads}}))Object.defineProperty(globalThis,k,{configurable:true,value});
 const controls=arenaControls(root,()=>true);
 t.after(()=>{controls.dispose();for(const [k,d] of Object.entries(saved)){if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}});
 function emit(target,type,fields={}){const e=new Event(type,{cancelable:true});Object.assign(e,fields);target.dispatchEvent(e);}
 function key(code){emit(win,'keydown',{code});emit(win,'keyup',{code});}
 function pointer(code){const btn={dataset:{control:code},setPointerCapture(){}};const e=new Event('pointerdown',{cancelable:true});Object.defineProperties(e,{pointerId:{value:1},target:{value:{closest:()=>btn}}});root.dispatchEvent(e);emit(win,'pointerup',{pointerId:1});}
 return {controls,key,pointer,pads:v=>{pads=v;},emit,win};
}
for(const edge of ['key','pointer'])for(const replacement of [false,true])test(`${edge}: ${replacement?'replacement':'initial'} controller observed neutral before poll retains subsequent fresh kick`,t=>{
 const f=fixture(t);
 if(replacement){f.pads([pad('old')]);assert.deepEqual(f.controls.sample(),neutral);}
 f.pads([pad('new')]);f[edge]('KeyE');
 f.pads([pad('new',[1])]);
 assert.deepEqual(f.controls.sample(),{...neutral,act:'action',pressId:1});
 assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:2});
 assert.deepEqual(f.controls.sample(),neutral);assert.equal(f.controls.dropped,0);
});
for(const edge of ['key','pointer'])test(`${edge}: already held replacement attack is not inherited, release rearms it`,t=>{
 const f=fixture(t);f.pads([pad('old')]);f.controls.sample();
 f.pads([pad('new',[1])]);f[edge]('KeyE');
 assert.deepEqual(f.controls.sample(),{...neutral,act:'action',pressId:1});assert.deepEqual(f.controls.sample(),neutral);
 f.pads([pad('new')]);assert.deepEqual(f.controls.sample(),neutral);
 f.pads([pad('new',[1])]);assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:2});
});
test('ten ordered action/kick edges survive five observed controller replacements without inherited attacks',t=>{
 const f=fixture(t);f.pads([pad('old')]);f.controls.sample();const got=[];
 for(let i=0;i<5;i++){
  const id=`replacement-${i}`;f.pads([pad(id)]);f.key('KeyE');f.pads([pad(id,[1])]);
  got.push(f.controls.sample(),f.controls.sample());
  assert.deepEqual(f.controls.sample(),neutral);
 }
 assert.deepEqual(got,Array.from({length:10},(_,i)=>({...neutral,act:i%2?'kick':'action',pressId:i+1})));assert.equal(f.controls.dropped,0);
});
test('same-pad capture does not claim or erase a controller edge awaiting poll',t=>{
 const f=fixture(t);f.pads([pad('current')]);f.controls.sample();f.pads([pad('current',[1])]);f.key('KeyE');
 assert.deepEqual(f.controls.sample(),{...neutral,act:'action',pressId:1});assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:2});
});
test('disconnect after keyboard observation still rearms a held replacement',t=>{
 const f=fixture(t),first=pad('same');f.pads([first]);f.key('KeyE');f.emit(f.win,'gamepaddisconnected',{gamepad:first});f.pads([pad('same',[1])]);
 assert.deepEqual(f.controls.sample(),{...neutral,act:'action',pressId:1});assert.deepEqual(f.controls.sample(),neutral);
 f.pads([pad('same')]);f.controls.sample();f.pads([pad('same',[1])]);assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:2});
});
