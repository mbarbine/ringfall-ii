// tests/gameplay-mouse-chord.test.js
// A primary mouse hold belongs to the initiating button, not the entire chord.
import test from 'node:test';
import assert from 'node:assert/strict';
import {Input} from '../src/input.js';

function fixture(run){
 const saved=new Map(['window','document','navigator'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 function target(control){
  const listeners=new Map(),classes=new Set();
  return {listeners,dataset:control?{control}:{},hidden:true,style:{setProperty(){},removeProperty(){}},
   classList:{add(...xs){xs.forEach(x=>classes.add(x));},remove(...xs){xs.forEach(x=>classes.delete(x));},contains:x=>classes.has(x),toggle(){}},
   setAttribute(){},setPointerCapture(){},hasPointerCapture(){return false;},closest(){return this;},
   addEventListener(type,fn){const list=listeners.get(type)??[];list.push(fn);listeners.set(type,list);}};
 }
 const win=target(),node=target(),guard=target('guard'),runButton=target('run'),kick=target('kick');
 const buttons=[guard,runButton,kick],attempts=[];
 let active=true;
 try{
  Object.defineProperties(globalThis,{window:{configurable:true,value:win},document:{configurable:true,value:{getElementById:()=>node,querySelector:()=>node,querySelectorAll:s=>s==='[data-control]'?buttons:[],addEventListener(){},elementFromPoint:()=>kick}},navigator:{configurable:true,value:{getGamepads:()=>[]}}});
  const input=new Input(()=>active,undefined,undefined,()=>39);
  input.push=act=>attempts.push(act);input.captureGuard=ticks=>{input.guardTap=ticks;};
  const fire=(dest,type,pointerId,pointerType,buttons,fields={})=>{
   const e={type,pointerId,pointerType,buttons,button:0,timeStamp:performance.now(),defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},composedPath:()=>[dest],...fields};
   for(const fn of win.listeners.get(type)??[])fn(e);
   if(dest!==win)for(const fn of dest.listeners.get(type)??[])fn(e);
   return e;
  };
  return run({input,guard,runButton,kick,win,attempts,fire,setActive:value=>{active=value;}});
 }finally{for(const [k,d] of saved)if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}
}
for(const name of ['guard','runButton'])test(`${name}: primary chord release relinquishes hold immediately`,()=>fixture(f=>{
 const el=f[name];f.fire(el,'pointerdown',1,'mouse',1);f.fire(el,'pointermove',1,'mouse',3);
 assert.equal(f.input.touches.has(1),true);assert.equal(el.classList.contains('held'),true);
 const e=f.fire(f.win,'pointermove',1,'mouse',2);
 assert.equal(f.input.touches.has(1),false);assert.equal(el.classList.contains('held'),false);
 assert.equal(e.defaultPrevented,false);assert.deepEqual(f.attempts,[]);
 if(name==='guard')assert.equal(f.input.guardTap,0);
 f.fire(f.win,'pointerup',1,'mouse',0);assert.deepEqual(f.attempts,[]);
 f.fire(el,'pointerdown',1,'mouse',1);assert.equal(f.input.touches.has(1),true);
}));
test('mouse primary release cannot cancel another touch or its Guard tap',()=>fixture(f=>{
 f.fire(f.guard,'pointerdown',2,'touch',1);f.fire(f.guard,'pointerdown',1,'mouse',1);
 f.fire(f.win,'pointermove',1,'mouse',2);
 assert.deepEqual([...f.input.touches.keys()],[2]);assert.equal(f.guard.classList.contains('held'),true);assert.equal(f.input.guardTap,10);
 f.fire(f.win,'pointercancel',2,'touch',0);assert.equal(f.guard.classList.contains('held'),false);
}));
test('unrelated mouse movement and touch/pen movement leave owned holds intact',()=>fixture(f=>{
 f.fire(f.guard,'pointerdown',2,'touch',1);f.fire(f.runButton,'pointerdown',3,'pen',1);
 f.fire(f.win,'pointermove',1,'mouse',0);f.fire(f.win,'pointermove',2,'touch',0);f.fire(f.win,'pointermove',3,'pen',1);
 assert.deepEqual([...f.input.touches.keys()],[2,3]);assert.deepEqual(f.attempts,[]);
}));
test('pen primary lift cancels only its owned hold without an attack or a lost touch',()=>fixture(f=>{
 f.fire(f.guard,'pointerdown',2,'touch',1);f.fire(f.runButton,'pointerdown',3,'pen',1);
 const e=f.fire(f.win,'pointermove',3,'pen',0);
 assert.deepEqual([...f.input.touches.keys()],[2]);
 assert.equal(f.runButton.classList.contains('held'),false);
 assert.equal(f.guard.classList.contains('held'),true);assert.equal(f.input.guardTap,10);
 assert.equal(e.defaultPrevented,false);assert.deepEqual(f.attempts,[]);
 f.fire(f.win,'pointerup',3,'pen',0);
 assert.deepEqual([...f.input.touches.keys()],[2]);assert.deepEqual(f.attempts,[]);
}));
test('normal Guard pointerup retains deliberate slide and one-shot release',()=>fixture(f=>{
 f.fire(f.guard,'pointerdown',1,'mouse',1);f.fire(f.win,'pointerup',1,'mouse',0);
 f.fire(f.win,'pointerup',1,'mouse',0);assert.deepEqual(f.attempts,['kick']);assert.equal(f.input.touches.size,0);
}));
test('inactive owner still releases a stranded mouse hold without a new attack',()=>fixture(f=>{
 f.fire(f.guard,'pointerdown',1,'mouse',1);f.setActive(false);f.fire(f.win,'pointermove',1,'mouse',0);
 assert.equal(f.input.touches.size,0);assert.equal(f.input.guardTap,0);assert.deepEqual(f.attempts,[]);
}));
