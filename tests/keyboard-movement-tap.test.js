import test from "node:test";
import assert from "node:assert/strict";
import {Input,movementTapWindowMs} from "../src/input.js";
function keyboard(run,rules=39) {
  const prior=new Map(["window","document","navigator"].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  const listeners=new Map();
  const node={hidden:true,dataset:{},style:{setProperty(){},removeProperty(){}},classList:{toggle(){},add(){},remove(){}},setAttribute(){},addEventListener(){}};
  let active=true;
  const dispatch=(type,code,repeat=false)=>listeners.get(type)?.({code,repeat,timeStamp:performance.now(),preventDefault(){}});
  try {
    Object.defineProperties(globalThis,{
      window:{configurable:true,value:{addEventListener(type,fn){listeners.set(type,fn);}}},
      navigator:{configurable:true,value:{getGamepads:()=>[]}},
      document:{configurable:true,value:{addEventListener(){},getElementById:()=>node,querySelector:()=>node,querySelectorAll:()=>[]}},
    });
    const input=new Input(()=>active,undefined,undefined,()=>rules);
    return run({input,down:(k,repeat)=>dispatch("keydown",k,repeat),up:k=>dispatch("keyup",k),pause:()=>{active=false;},resume:()=>{active=true;}});
  } finally {
    for(const [key,descriptor] of prior)if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];
  }
}
test("WASD and arrow flicks between samples produce only one steering tick",()=>keyboard(({input,down,up})=>{
  for(const [key,x,z] of [["KeyW",0,-1],["KeyA",-1,0],["ArrowDown",0,1],["ArrowRight",1,0]]){
    down(key);up(key);assert.equal(input.pendingMovement,true);
    assert.deepEqual(input.sample(null,39),{x,z,run:false,guard:false,act:null});
    assert.equal(input.pendingMovement,false);
    assert.deepEqual(input.sample(null,39),{x:0,z:0,run:false,guard:false,act:null});
  }
}));
test("the newest real flick keeps its direction and press-time Shift; repeats do not create movement",()=>keyboard(({input,down,up})=>{
  down("KeyA");up("KeyA");down("ShiftLeft");down("KeyD");up("KeyD");up("ShiftLeft");
  assert.deepEqual(input.sample(null,39),{x:1,z:0,run:true,guard:false,act:null});
  down("KeyA",true);up("KeyA");assert.equal(input.pendingMovement,false);
}));
test("a hold, Guard, or explicit attack wins over stale tap movement",()=>keyboard(({input,down,up})=>{
  down("KeyA");up("KeyA");down("KeyW");assert.equal(input.sample(null,39).z,-1);up("KeyW");
  down("KeyA");up("KeyA");down("KeyI");up("KeyI");
  assert.deepEqual(input.sample(null,39),{x:0,z:0,run:false,guard:true,act:null});
  down("KeyD");up("KeyD");down("KeyJ");up("KeyJ");const attack=input.sample(null,39);
  assert.equal(attack.act,"punch");assert.equal(attack.x,0);assert.equal(input.sample(null,39).x,0);
}));
test("pause, ownership reset and expiry cannot release stale steering",()=>keyboard(({input,down,up,pause,resume})=>{
  down("KeyD");up("KeyD");pause();input.pollGamepad();resume();assert.equal(input.sample(null,39).x,0);
  down("KeyD");up("KeyD");input.clear();assert.equal(input.sample(null,39).x,0);
  down("KeyD");up("KeyD");input.moveCapture.at=performance.now()-movementTapWindowMs-1;
  assert.equal(input.pendingMovement,false);assert.equal(input.sample(null,39).x,0);
}));
test("legacy input sampling does not emit a synthesized navigation tick",()=>keyboard(({input,down,up})=>{
  down("KeyD");up("KeyD");assert.equal(input.pendingMovement,false);
  assert.deepEqual(input.sample(null,38),{x:0,z:0,run:false,guard:false,act:null});
},38));
