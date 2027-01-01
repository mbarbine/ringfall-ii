// tests/gameplay-inactive-pointer-epoch.test.js — Retire pointer holds when gameplay closes without a release.
import test from 'node:test';
import assert from 'node:assert/strict';
import {Input} from '../src/input.js';
import {bindStick} from '../src/thumbstick.js';

function surface(){
  const handlers=new Map(),classes=new Set(),captured=new Set();
  return {isConnected:true,classes,captured,
    style:{setProperty(){},removeProperty(){}},
    classList:{add(...v){for(const k of v)classes.add(k);},remove(...v){for(const k of v)classes.delete(k);},toggle(k,v){if(v)classes.add(k);else classes.delete(k);}},
    getBoundingClientRect:()=>({left:0,top:0,width:100,height:100}),
    contains:()=>true,setPointerCapture:id=>captured.add(id),hasPointerCapture:id=>captured.has(id),releasePointerCapture:id=>captured.delete(id),
    addEventListener(type,fn){const a=handlers.get(type)??[];a.push(fn);handlers.set(type,a);},
    emit(type,fields={}){const e={type,timeStamp:1,button:0,buttons:1,pointerId:1,pointerType:'touch',clientX:100,clientY:50,target:this,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},...fields};for(const fn of handlers.get(type)??[])fn(e);},
  };
}
function fixture(run,rules=39){
  const prior=new Map(['window','document','navigator'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  const win=surface(),doc=surface(),pad=surface(),guard=surface(),runButton=surface();
  let active=true,aims=0;const flicks=[];
  try{
    Object.defineProperties(globalThis,{window:{configurable:true,value:win},document:{configurable:true,value:doc},navigator:{configurable:true,value:{getGamepads:()=>[]}}});
    const input=Object.create(Input.prototype);
    const bound=bindStick(pad,()=>active,()=>aims++,v=>flicks.push(v));
    Object.assign(input,{active:()=>active,rules:()=>rules,held:new Set(['KeyW']),touches:new Map(),edges:[],padButtons:[],guardTap:10,clickGuard:true,stick:bound.stick,retireStick:bound.retireUnavailable});
    // There is no selected gamepad in this fixture; other device paths are not under test.
    input.syncPadOwnership=p=>assert.equal(p,undefined);
    input.controls=()=>{throw new Error('timer-only no-pad fixture must not read controls');};
    const hold=(id,control,element)=>{element.classList.add('held');input.touches.set(id,{control,element,pointerType:'touch'});};
    return run({input,pad,win,guard,runButton,hold,active:v=>{active=v;},aims:()=>aims,flicks});
  }finally{for(const [k,d] of prior)if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}
}

test('inactive no-pad timer retires Guard, Run and their held presentation before reopening',()=>fixture(f=>{
  f.hold(2,'guard',f.guard);f.hold(3,'run',f.runButton);f.active(false);f.input.pollGamepad(true);f.active(true);
  assert.equal(f.input.touches.size,0);assert.equal(f.guard.classes.has('held'),false);assert.equal(f.runButton.classes.has('held'),false);
  assert.equal(f.input.held.size,0);assert.equal(f.input.guardTap,0);assert.equal(f.input.clickGuard,false);
}));
test('inactive timer retires a deflected stick without waiting for a pointer event or reserving a flick',()=>fixture(f=>{
  f.pad.emit('pointerdown');assert.equal(f.input.stick.run,true);f.active(false);f.input.pollGamepad(true);f.active(true);
  assert.deepEqual(f.input.stick,{x:0,z:0,run:false});assert.equal(f.pad.captured.size,0);assert.equal(f.pad.classes.has('tracking'),false);assert.deepEqual(f.flicks,[null,null]);
  f.win.emit('pointermove',{clientX:0});assert.deepEqual(f.input.stick,{x:0,z:0,run:false});
  f.pad.emit('pointerdown',{pointerId:4,clientX:0});assert.equal(f.input.stick.x,-1);
}));
test('a centered initiating contact is retired too; repeated inactive polls do not reset again',()=>fixture(f=>{
  f.pad.emit('pointerdown',{clientX:50});assert.equal(f.pad.classes.has('tracking'),true);f.active(false);f.input.pollGamepad(true);
  const count=f.aims();f.input.pollGamepad(true);assert.equal(f.aims(),count);assert.equal(f.pad.captured.size,0);assert.deepEqual(f.flicks,[null,null]);
  f.active(true);f.pad.emit('pointerdown',{pointerId:5});assert.equal(f.input.stick.run,true);
}));
test('an active timer preserves legitimate concurrent touch and stick ownership',()=>fixture(f=>{
  f.hold(2,'guard',f.guard);f.pad.emit('pointerdown');f.input.pollGamepad(true);assert.equal(f.input.touches.size,1);assert.equal(f.guard.classes.has('held'),true);assert.equal(f.input.stick.run,true);assert.equal(f.pad.captured.size,1);assert.deepEqual(f.flicks,[null]);
}));
test('historical rules retain their existing inactive timer ownership semantics',()=>fixture(f=>{
  f.hold(2,'guard',f.guard);f.pad.emit('pointerdown');f.active(false);f.input.pollGamepad(true);assert.equal(f.input.touches.size,1);assert.equal(f.input.held.size,1);assert.equal(f.input.stick.run,true);
},38));
