// tests/gameplay-gpu-page-lifecycle.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaControls} from '../src/gpu-arena-controls.js';
const neutral={x:0,z:0,run:false,guard:false,act:null};
function fixture(t){
 const saved=Object.fromEntries(['window','document','navigator'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const win=new EventTarget(),doc=new EventTarget(),root=new EventTarget();
 let pads=[],polls=0,focused=true,active=true;
 doc.hidden=false;doc.hasFocus=()=>focused;root.contains=()=>true;
 for(const [k,value] of Object.entries({window:win,document:doc,navigator:{getGamepads(){polls++;return pads;}}}))Object.defineProperty(globalThis,k,{configurable:true,value});
 const controls=arenaControls(root,()=>active);
 t.after(()=>{controls.dispose();for(const [k,d] of Object.entries(saved)){if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}});
 const event=(target,type,fields={})=>{const e=new Event(type,{cancelable:true});Object.assign(e,fields);target.dispatchEvent(e);return e;};
 const key=(code,type='keydown')=>event(win,type,{code});
 const pointer=(code,id)=>{const e=new Event('pointerdown',{cancelable:true});Object.assign(e,{pointerId:id,button:0,pointerType:'touch'});Object.defineProperty(e,'target',{value:{closest:()=>({dataset:{control:code},setPointerCapture(){}})}});root.dispatchEvent(e);return e;};
 return {controls,key,pointer,visibility:value=>{doc.hidden=value;event(doc,'visibilitychange');},event:(type,fields)=>event(win,type,fields),pads:value=>{pads=value;},polls:()=>polls,focus:value=>{focused=value;},active:value=>{active=value;}};
}
const pad=buttons=>({id:'controller',index:0,connected:true,axes:[0,0],buttons:Array.from({length:16},(_,i)=>({pressed:buttons.includes(i)}))});
test('pagehide without blur closes queued keyboard and touch ownership before restoration',t=>{
 const f=fixture(t);f.key('KeyW');f.pointer('KeyI',1);f.key('KeyE');
 assert.equal(f.event('pagehide',{persisted:true}).defaultPrevented,false);
 f.event('pageshow',{persisted:true});assert.deepEqual(f.controls.sample(),neutral);
 f.key('KeyK');assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:2});
 assert.deepEqual(f.controls.sample(),neutral);
});
test('hidden page epoch rejects keyboard and pointer inputs even if focus fires before pageshow',t=>{
 const f=fixture(t);f.event('pagehide',{persisted:true});f.event('focus');
 const before=f.polls();assert.equal(f.key('KeyE').defaultPrevented,false);assert.equal(f.pointer('KeyI',1).defaultPrevented,false);
 assert.deepEqual(f.controls.sample(),neutral);assert.equal(f.polls(),before);
 f.event('pageshow',{persisted:true});f.key('KeyK');assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:1});
});
test('restoration rearms controller without inventing an inherited held attack',t=>{
 const f=fixture(t);f.pads([pad([])]);f.controls.sample();f.event('pagehide',{persisted:true});f.pads([pad([0])]);
 const before=f.polls();assert.deepEqual(f.controls.sample(),neutral);assert.equal(f.polls(),before);
 f.event('pageshow',{persisted:true});assert.deepEqual(f.controls.sample(),neutral);
 f.pads([pad([])]);assert.deepEqual(f.controls.sample(),neutral);f.pads([pad([0])]);assert.deepEqual(f.controls.sample(),{...neutral,act:'punch',pressId:1});
});
test('restored unfocused document waits for actual focus before admitting presses',t=>{
 const f=fixture(t);f.event('pagehide',{persisted:true});f.focus(false);f.event('pageshow',{persisted:true});
 assert.equal(f.key('KeyE').defaultPrevented,false);assert.deepEqual(f.controls.sample(),neutral);
 f.focus(true);f.event('focus');f.key('KeyK');assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:1});
});
test('initial pageshow is not an ownership reset when no pagehide occurred',t=>{
 const f=fixture(t);f.key('KeyE');f.event('pageshow',{persisted:false});assert.deepEqual(f.controls.sample(),{...neutral,act:'action',pressId:1});
});
test('visible but unfocused document rejects input after a hidden epoch without blur',t=>{
 const f=fixture(t);f.key('KeyE');f.visibility(true);f.focus(false);f.visibility(false);
 f.pads([pad([0])]);const before=f.polls();assert.equal(f.key('KeyK').defaultPrevented,false);
 assert.equal(f.pointer('KeyI',1).defaultPrevented,false);assert.deepEqual(f.controls.sample(),neutral);assert.equal(f.polls(),before);
 f.focus(true);f.event('focus');f.key('KeyK');assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:2});
});
test('visible focused document regains input after hidden blur without a separate focus event',t=>{
 const f=fixture(t);f.visibility(true);f.focus(false);f.event('blur');f.focus(true);f.visibility(false);
 assert.equal(f.key('KeyE').defaultPrevented,true);assert.deepEqual(f.controls.sample(),{...neutral,act:'action',pressId:1});
});
test('redundant visible notification preserves accepted input when focus is unchanged',t=>{
 const f=fixture(t);f.key('KeyE');f.visibility(false);assert.deepEqual(f.controls.sample(),{...neutral,act:'action',pressId:1});
});
test('visible notification cannot reopen pagehide epoch before pageshow',t=>{
 const f=fixture(t);f.event('pagehide',{persisted:true});f.visibility(true);f.visibility(false);
 assert.equal(f.key('KeyE').defaultPrevented,false);assert.deepEqual(f.controls.sample(),neutral);
 f.event('pageshow',{persisted:true});f.key('KeyK');assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:1});
});

test('redundant focus preserves ten admitted mixed attack edges and active modifiers',t=>{
 const f=fixture(t);f.key('KeyW');f.pointer('KeyI',1);
 for(let i=0;i<10;i++){
  const code=i%2?'KeyK':'KeyE';f.key(code);f.key(code,'keyup');
 }
 f.event('focus');
 for(let i=0;i<10;i++)assert.deepEqual(f.controls.sample(),{...neutral,z:-1,guard:true,act:i%2?'kick':'action',pressId:i+1});
 assert.deepEqual(f.controls.sample(),{...neutral,z:-1,guard:true});assert.equal(f.controls.dropped,0);
});
test('delayed focus after visibility restoration does not invalidate a new ownership epoch',t=>{
 const f=fixture(t);f.key('KeyE');f.visibility(true);f.focus(false);f.event('blur');
 f.focus(true);f.visibility(false);f.key('KeyK');f.event('focus');
 assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:2});assert.deepEqual(f.controls.sample(),neutral);
});
test('delayed focus after pageshow preserves an admitted touch attack but not a pre-hide attack',t=>{
 const f=fixture(t);f.key('KeyE');f.event('pagehide',{persisted:true});f.event('pageshow',{persisted:true});
 f.pointer('KeyK',3);f.event('focus');
 assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:2});assert.deepEqual(f.controls.sample(),neutral);
});
test('redundant focus must not suppress a newly pressed controller attack or repeat a held attack',t=>{
 const f=fixture(t);f.pads([pad([])]);assert.deepEqual(f.controls.sample(),neutral);
 f.pads([pad([0])]);f.event('focus');assert.deepEqual(f.controls.sample(),{...neutral,act:'punch',pressId:1});
 f.event('focus');assert.deepEqual(f.controls.sample(),neutral);
 f.pads([pad([])]);assert.deepEqual(f.controls.sample(),neutral);
 f.pads([pad([1])]);assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:2});
});
test('an actual blur and focus transition still cancels prior keyboard and pointer ownership',t=>{
 const f=fixture(t);f.key('KeyW');f.pointer('KeyI',1);f.key('KeyE');
 f.focus(false);f.event('blur');f.focus(true);f.event('focus');
 assert.deepEqual(f.controls.sample(),neutral);f.key('KeyK');assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:2});
});

for(const notification of ['focus','visibilitychange','pageshow'])test(`closed active gate observed by ${notification} cancels old ownership before reopening`,t=>{
 const f=fixture(t);f.key('KeyW');f.pointer('KeyI',1);f.key('KeyE');
 f.active(false);
 if(notification==='visibilitychange')f.visibility(false);else f.event(notification);
 f.active(true);
 assert.deepEqual(f.controls.sample(),neutral);
 f.key('KeyK');assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:2});
 assert.deepEqual(f.controls.sample(),neutral);
});
