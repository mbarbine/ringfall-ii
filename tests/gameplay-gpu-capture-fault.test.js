// tests/gameplay-gpu-capture-fault.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaControls} from '../src/gpu-arena-controls.js';
const neutral={x:0,z:0,run:false,guard:false,act:null};
class Target {
 listeners=new Map();
 addEventListener(type,fn){const list=this.listeners.get(type)??[];list.push(fn);this.listeners.set(type,list);}
 emit(type,fields={}){const event={type,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},...fields};for(const fn of this.listeners.get(type)??[])fn(event);return event;}
}
function fixture(t){
 const saved=new Map(['window','document','navigator'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const win=new Target(),doc=new Target(),root=new Target();doc.hidden=false;doc.hasFocus=()=>true;
 for(const [k,value] of Object.entries({window:win,document:doc,navigator:{getGamepads:()=>[]}}))Object.defineProperty(globalThis,k,{configurable:true,value});
 const controls=arenaControls(root,()=>true);
 t.after(()=>{controls.dispose();for(const [k,d] of saved)if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];});
 return {controls,down(code,id,error){const button={dataset:{control:code},setPointerCapture(){if(error)throw error;}};root.emit('pointerdown',{pointerId:id,button:0,pointerType:'touch',target:{closest:()=>button}});},up(id){win.emit('pointerup',{pointerId:id});},key(code){win.emit('keydown',{code});win.emit('keyup',{code});}};
}
for(const name of ['InvalidStateError','Error']){
 const fault=()=>name==='Error'?new Error('capture adapter unavailable'):new DOMException('capture unavailable',name);
 test(`${name}: optional pointer capture failure preserves ten ordered mixed inputs`,t=>{
  const f=fixture(t);
  for(let i=0;i<10;i++){if(i%2){f.down('KeyK',i,fault());f.up(i);}else f.key('KeyE');}
  for(let i=0;i<10;i++)assert.deepEqual(f.controls.sample(),{...neutral,act:i%2?'kick':'action',pressId:i+1});
  assert.deepEqual(f.controls.sample(),neutral);assert.equal(f.controls.dropped,0);
 });
 test(`${name}: fallback movement and guard release independently on window`,t=>{
  const f=fixture(t);f.down('KeyW',1,fault());f.down('KeyI',2,fault());
  assert.deepEqual(f.controls.sample(),{...neutral,z:-1,guard:true});
  f.up(1);f.key('KeyE');assert.deepEqual(f.controls.sample(),{...neutral,guard:true,act:'action',pressId:1});
  f.up(2);assert.deepEqual(f.controls.sample(),neutral);
 });
}
test('inactive pointer cannot hold movement; its physical attack edge remains singular',t=>{
 const f=fixture(t),fault=new DOMException('inactive pointer','NotFoundError');
 f.down('KeyW',1,fault);assert.deepEqual(f.controls.sample(),neutral);
 f.down('KeyK',2,fault);f.up(2);assert.deepEqual(f.controls.sample(),{...neutral,act:'kick',pressId:1});assert.deepEqual(f.controls.sample(),neutral);
});
