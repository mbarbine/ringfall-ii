// tests/standard-gamepad-reconnect.test.js
// Selected controller identity must survive browser disconnects between polls.
import test from 'node:test';
import assert from 'node:assert/strict';
import {Input} from '../src/input.js';

function fixture(run){
  const prior=new Map(['window','document','navigator'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  const listeners=new Map();let pads=[];
  const node={hidden:true,dataset:{},style:{setProperty(){},removeProperty(){}},classList:{toggle(){},add(){},remove(){}},setAttribute(){},addEventListener(){}};
  const fire=(type,fields={})=>{
    const event={type,timeStamp:performance.now(),preventDefault(){},...fields};
    for(const fn of listeners.get(type)??[])fn(event);
  };
  try{
    Object.defineProperties(globalThis,{
      window:{configurable:true,value:{addEventListener(type,fn){const list=listeners.get(type)??[];list.push(fn);listeners.set(type,list);}}},
      document:{configurable:true,value:{addEventListener(){},getElementById:()=>node,querySelector:()=>node,querySelectorAll:()=>[]}},
      navigator:{configurable:true,value:{getGamepads:()=>pads}},
    });
    const input=new Input(()=>true,undefined,undefined,()=>39);
    return run({input,set:(...value)=>{pads=value;},poll:()=>input.pollGamepad(true),sample:()=>input.sample(null,39),
      connect:gamepad=>fire('gamepadconnected',{gamepad}),disconnect:gamepad=>fire('gamepaddisconnected',{gamepad}),key:code=>fire('keydown',{code})});
  }finally{
    for(const [key,descriptor] of prior)if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];
  }
}
const pad=(buttons=[],axes=[0,0],index=0,id='controller-a')=>({index,id,connected:true,axes,buttons:Array.from({length:16},(_,i)=>({pressed:buttons.includes(i)}))});
const neutral={x:0,z:0,guard:false,run:false,act:null};

test('same-slot same-model reconnect between polls cannot manufacture an attack',()=>fixture(f=>{
  const first=pad();f.set(first);assert.deepEqual(f.sample(),neutral);
  f.disconnect(first);f.set(pad([0]));assert.deepEqual(f.sample(),neutral);
  f.set(pad());f.poll();f.set(pad([0]));assert.equal(f.sample().pressId,1);assert.deepEqual(f.sample(),neutral);
}));
test('a pending controller brake cannot cross a disconnect boundary',()=>fixture(f=>{
  const first=pad([5]);f.set(first);f.poll();assert.equal(f.input.guardTap,1);
  f.disconnect(first);f.set(pad());assert.deepEqual(f.sample(),neutral);
  f.set(pad([5]));assert.equal(f.sample().guard,true);
}));
test('an old controller flick cannot cross an event-only reconnect',()=>fixture(f=>{
  const first=pad([],[1,0]);f.set(first);f.poll();assert.equal(f.input.pendingMovement,true);
  f.disconnect(first);f.set(pad());assert.deepEqual(f.sample(),neutral);assert.equal(f.input.pendingMovement,false);
  f.set(pad([],[-1,0]));f.poll();f.set(pad());f.poll();assert.equal(f.sample().x,-1);assert.deepEqual(f.sample(),neutral);
}));
test('an admitted press survives disconnect but inherited replacement buttons are suppressed',()=>fixture(f=>{
  const first=pad([0],[-1,0]);f.set(first);f.poll();assert.equal(f.input.pendingAction,true);
  f.disconnect(first);f.set(pad([1],[1,0]));const queued=f.sample();
  assert.deepEqual([queued.act,queued.pressId,queued.x],['punch',1,-1]);assert.equal(f.sample().act,null);
  f.set(pad());f.poll();f.set(pad([1],[1,0]));const next=f.sample();
  assert.deepEqual([next.act,next.pressId,next.x],['kick',2,1]);
  assert.deepEqual(f.input.recentCaptures().map(({pressId,status})=>[pressId,status]),[[1,'dispatched'],[2,'dispatched']]);
}));
test('disconnecting another controller does not suppress the selected controller fresh press',()=>fixture(f=>{
  const first=pad();f.set(first);f.poll();f.disconnect(pad([],[],1,'controller-b'));
  f.set(pad([0]));assert.equal(f.sample().pressId,1);assert.deepEqual(f.sample(),neutral);
}));
test('a selected controller disconnect does not consume an independent keyboard brake',()=>fixture(f=>{
  const first=pad();f.set(first);f.poll();f.key('KeyI');assert.equal(f.input.guardTap,10);
  f.disconnect(first);f.set(pad());assert.equal(f.sample().guard,true);assert.equal(f.input.guardTap,9);
}));

for(const observation of ['connect','fallback','aim','keyboard'])test(`replacement observed by ${observation} keeps a fresh kick before the next poll`,()=>fixture(f=>{
  const first=pad(),next=pad([],[-1,0],1,'controller-b');
  f.set(first);f.poll();f.set(null,next);
  if(observation==='connect')f.connect(next);
  if(observation==='fallback')f.disconnect(first);
  if(observation==='aim')assert.equal(f.input.aim.x,-1);
  if(observation==='keyboard')f.key('KeyJ');
  f.set(null,pad([1],[1,0],1,'controller-b'));
  const entries=observation==='keyboard'?[f.sample(),f.sample()]:[f.sample()];
  assert.deepEqual(entries.map(row=>[row.act,row.pressId,row.x]),observation==='keyboard'?
    [['punch',1,-1],['kick',2,1]]:[['kick',1,1]]);
  assert.equal(f.sample().act,null);
}));
test('an observed replacement cannot inherit a held attack or spend a new press ID',()=>fixture(f=>{
  const old=pad(),held=pad([1]);
  f.set(old);f.poll();f.set(held);f.connect(held);
  assert.deepEqual(f.sample(),neutral);
  f.set(old);f.poll();f.set(held);
  assert.equal(f.sample().pressId,1);assert.deepEqual(f.sample(),neutral);
}));
test('a delayed connection event from another pad cannot erase a new press',()=>fixture(f=>{
  const old=pad(),next=pad([],[],0,'new');
  f.set(old);f.poll();f.set(next);f.connect(next);
  f.set(pad([0],[],0,'new'));f.connect(old);
  assert.equal(f.sample().act,'punch');assert.deepEqual(f.sample(),neutral);
}));
