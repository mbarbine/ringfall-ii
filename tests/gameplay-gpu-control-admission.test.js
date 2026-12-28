// tests/gameplay-gpu-control-admission.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaControls} from '../src/gpu-arena-controls.js';
const neutral={x:0,z:0,run:false,guard:false,act:null};
function fixture(t){
 const saved=Object.fromEntries(['window','document','navigator'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const win=new EventTarget(),doc=new EventTarget(),root=new EventTarget(),members=new Set();
 doc.hidden=false;doc.hasFocus=()=>true;root.contains=button=>members.has(button);
 for(const [k,value] of Object.entries({window:win,document:doc,navigator:{getGamepads:()=>[]}}))Object.defineProperty(globalThis,k,{configurable:true,value});
 const controls=arenaControls(root,()=>true);
 t.after(()=>{controls.dispose();for(const [k,d] of Object.entries(saved)){if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}});
 function button(code){const b={dataset:{control:code},disabled:false,fieldsetDisabled:false,isConnected:true,matches(s){return s===':disabled'&&(this.disabled||this.fieldsetDisabled);},setPointerCapture(){}};members.add(b);return b;}
 function pointer(b,id,type='pointerdown'){const e=new Event(type,{cancelable:true});Object.assign(e,{pointerId:id,button:0,pointerType:'touch'});Object.defineProperty(e,'target',{value:{closest:()=>b}});root.dispatchEvent(e);return e;}
 function key(code,type='keydown'){const e=new Event(type,{cancelable:true});Object.assign(e,{code});win.dispatchEvent(e);return e;}
 return {controls,button,pointer,key};
}
for(const flag of ['disabled','fieldsetDisabled']){
 test(`${flag} action cannot claim a press or consume its pointer`,t=>{
  const f=fixture(t),action=f.button('KeyE');action[flag]=true;
  assert.equal(f.pointer(action,1).defaultPrevented,false);assert.deepEqual(f.controls.sample(),neutral);
  action[flag]=false;assert.equal(f.pointer(action,1).defaultPrevented,true);
  assert.deepEqual(f.controls.sample(),{...neutral,act:'action',pressId:1});
 });
}
test('disabled movement owner and remapped Guard owner relinquish only their own holds',t=>{
 const f=fixture(t),move=f.button('KeyW'),guard=f.button('KeyI'),right=f.button('KeyD');
 f.pointer(move,1);f.pointer(guard,2);f.pointer(right,3);
 assert.deepEqual(f.controls.sample(),{...neutral,x:1/Math.SQRT2,z:-1/Math.SQRT2,guard:true});
 move.fieldsetDisabled=true;guard.dataset.control='KeyK';f.key('KeyE');
 assert.deepEqual(f.controls.sample(),{...neutral,x:1,act:'action',pressId:1});
 assert.deepEqual(f.controls.sample(),{...neutral,x:1});f.pointer(right,3,'pointerup');assert.deepEqual(f.controls.sample(),neutral);
});
test('button availability changes do not retract a valid captured edge or reacquire a hold',t=>{
 const f=fixture(t),action=f.button('KeyE'),guard=f.button('KeyI');f.pointer(guard,1);f.pointer(action,2);
 guard.disabled=true;action.disabled=true;
 assert.deepEqual(f.controls.sample(),{...neutral,guard:true,act:'action',pressId:1});
 guard.disabled=false;action.disabled=false;assert.deepEqual(f.controls.sample(),neutral);
 f.pointer(guard,1);f.pointer(action,2);assert.deepEqual(f.controls.sample(),{...neutral,guard:true,act:'action',pressId:2});
});
test('ten eligible mixed inputs remain ordered while an unavailable action is ignored',t=>{
 const f=fixture(t),kick=f.button('KeyK'),blocked=f.button('KeyJ');blocked.disabled=true;
 for(let i=0;i<10;i++){
  f.pointer(blocked,99);if(i%2){f.pointer(kick,i);f.pointer(kick,i,'pointerup');}
  else {f.key('KeyE');f.key('KeyE','keyup');}
 }
 for(let i=0;i<10;i++)assert.deepEqual(f.controls.sample(),{...neutral,act:i%2?'kick':'action',pressId:i+1});
 assert.deepEqual(f.controls.sample(),neutral);assert.equal(f.controls.dropped,0);
});
