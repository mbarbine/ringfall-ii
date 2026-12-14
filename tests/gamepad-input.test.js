// tests/gamepad-input.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {Input} from "../src/input.js";

function controller(run) {
  const original=Object.getOwnPropertyDescriptor(globalThis,"navigator");
  const pad={axes:[0,0],buttons:Array.from({length:12},()=>({pressed:false}))};
  Object.defineProperty(globalThis,"navigator",{configurable:true,value:{getGamepads:()=>[pad]}});
  const input=Object.create(Input.prototype);
  Object.assign(input,{held:new Set(),touches:new Map(),edges:[],padButtons:[],guardTap:0});
  try{run(input,pad);}finally{
    if(original)Object.defineProperty(globalThis,"navigator",original);else delete globalThis.navigator;
  }
}

test("a controller pulse survives release before the next gameplay sample with its original modifiers",()=>{
  controller((input,pad)=>{
    pad.axes[0]=-1;pad.buttons[5].pressed=pad.buttons[1].pressed=true;
    input.pollGamepad();
    pad.axes[0]=1;pad.buttons[5].pressed=pad.buttons[1].pressed=false;
    input.pollGamepad();
    assert.equal(input.pendingAction,true);
    assert.deepEqual(input.sample(null,21),{x:-1,z:0,guard:true,run:false,act:"kick"});
    assert.equal(input.sample(null,21).act,null);
    assert.equal(input.pendingAction,false);
  });
});

test("timer polling and sampling share one rising edge while a controller button is held",()=>{
  controller((input,pad)=>{
    pad.buttons[0].pressed=true;
    input.pollGamepad();input.pollGamepad();
    assert.equal(input.sample(null,21).act,"punch");
    for(let i=0;i<8;i++){input.pollGamepad();assert.equal(input.sample(null,21).act,null);}
    pad.buttons[0].pressed=false;input.pollGamepad();
    pad.buttons[0].pressed=true;input.pollGamepad();
    assert.equal(input.sample(null,21).act,"punch");
  });
});

test("a short controller Guard pulse survives for exactly one gameplay sample",()=>{
  controller((input,pad)=>{
    pad.buttons[5].pressed=true;input.pollGamepad();
    pad.buttons[5].pressed=false;input.pollGamepad();
    assert.equal(input.pendingAction,true);
    assert.equal(input.sample(null,21).guard,true);
    assert.equal(input.pendingAction,false);
    assert.equal(input.sample(null,21).guard,false);
  });
});

test("a menu consumes controller edges and never replays a held attack",()=>{
  controller((input,pad)=>{
    let active=false;
    input.active=()=>active;
    pad.buttons[0].pressed=true;
    pad.axes[0]=1;
    assert.equal(input.sample().x,0);
    assert.equal(input.pendingAction,false);
    active=true;
    assert.equal(input.sample().act,null);
    pad.buttons[0].pressed=false;
    input.pollGamepad();
    pad.buttons[0].pressed=true;
    assert.equal(input.sample().act,"punch");
  });
});

test("a bumper chord released over a menu cannot swallow the next Guard",()=>{
  controller((input,pad)=>{
    let active=true;
    input.active=()=>active;
    pad.buttons[5].pressed=true;
    pad.buttons[12]={pressed:true};
    assert.equal(input.sample().act,"kung");
    active=false;
    pad.buttons[5].pressed=pad.buttons[12].pressed=false;
    input.pollGamepad();
    pad.buttons[5].pressed=true;
    input.pollGamepad();
    active=true;
    const held=input.sample();
    assert.equal(held.guard,true);
    assert.equal(held.act,null);
  });
});

test("a slam produces a longer rumble than a block and scales with the landing",()=>{
  controller((input,pad)=>{
    const calls=[];
    input.padUsed=performance.now();
    pad.vibrationActuator={playEffect:(_,parameters)=>calls.push(parameters)};
    input.rumble({outcome:"block"});
    input.rumble({type:"dive-hit",slamPower:.81});
    input.rumble({type:"signature",slamPower:1.62});
    for(const key of ["duration","strongMagnitude","weakMagnitude"])
      assert.ok(calls[0][key]<calls[1][key] && calls[1][key]<calls[2][key]);
  });
});
