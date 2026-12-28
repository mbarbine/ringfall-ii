// tests/gameplay-standard-keyup.test.js
// Verify that a descendant cannot strand a previously owned physical key.
import test from 'node:test';
import assert from 'node:assert/strict';
import {Input} from '../src/input.js';

function fixture(run){
 const saved=new Map(['window','document','navigator'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
 const listeners=new Map();
 const win={addEventListener(type,fn,options){const list=listeners.get(type)??[];list.push({fn,capture:options===true||options?.capture===true});listeners.set(type,list);}};
 const node={hidden:true,dataset:{},style:{setProperty(){},removeProperty(){}},classList:{toggle(){},add(){},remove(){}},setAttribute(){},addEventListener(){}};
 let active=true;
 try{
  Object.defineProperties(globalThis,{window:{configurable:true,value:win},document:{configurable:true,value:{getElementById:()=>node,querySelector:()=>node,querySelectorAll:()=>[],addEventListener(){}}},navigator:{configurable:true,value:{getGamepads:()=>[]}}});
  const input=new Input(()=>active,undefined,undefined,()=>39),attempts=[],brakes=[],movement=[];
  input.push=act=>attempts.push(act);input.captureGuard=ticks=>brakes.push(ticks);input.captureMovement=()=>{movement.push(1);return false;};
  // Model window capture, descendant consumption, then window bubble.
  const key=(type,code,{consume=false,prevent=false,...fields}={})=>{
   const e={type,code,timeStamp:performance.now(),defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},...fields};
   for(const l of listeners.get(type)??[])if(l.capture)l.fn(e);
   if(prevent)e.preventDefault();
   if(!consume)for(const l of listeners.get(type)??[])if(!l.capture)l.fn(e);
   return e;
  };
  return run({input,attempts,brakes,movement,key,setActive:value=>{active=value;}});
 }finally{for(const [k,d] of saved)if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}
}
for(const [code,act] of [['KeyJ','punch'],['KeyK','kick'],['KeyE','action']])test(`${act}: consumed keyup cannot suppress the next physical press`,()=>fixture(f=>{
 f.key('keydown',code);f.key('keyup',code,{consume:true});f.key('keydown',code,{repeat:true});
 assert.equal(f.input.held.has(code),false);f.key('keydown',code);
 assert.deepEqual(f.attempts,[act,act]);
}));
test('ten alternating physical edges remain eligible across consumed releases',()=>fixture(f=>{
 const expected=[];for(let i=0;i<10;i++){const code=i%2?'KeyK':'KeyE';expected.push(i%2?'kick':'action');f.key('keydown',code);f.key('keyup',code,{consume:true});}
 assert.deepEqual(f.attempts,expected);assert.equal(f.input.held.size,0);
}));
test('consumed movement, Run and Guard releases clear only owned holds, even when inactive',()=>fixture(f=>{
 for(const code of ['KeyD','ShiftLeft','KeyI'])f.key('keydown',code);
 f.setActive(false);for(const code of ['KeyD','ShiftLeft','KeyI'])f.key('keyup',code,{consume:true});
 assert.equal(f.input.held.size,0);f.setActive(true);
 f.key('keydown','KeyD');f.key('keydown','KeyI');assert.equal(f.movement.length,2);assert.deepEqual(f.brakes,[10,10]);
}));
test('release listener never prevents native default or manufactures an action',()=>fixture(f=>{
 const e=f.key('keyup','KeyJ',{consume:true});assert.equal(e.defaultPrevented,false);assert.deepEqual(f.attempts,[]);
 f.key('keydown','KeyJ',{consume:true});assert.deepEqual(f.attempts,[]);
 f.key('keydown','KeyJ',{prevent:true});assert.deepEqual(f.attempts,[]);
}));
