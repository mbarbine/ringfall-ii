// tests/gamepad-input.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {Input,migrateBindings} from "../src/input.js";

function controller(run) {
  const original=Object.getOwnPropertyDescriptor(globalThis,"navigator");
  const originalDocument=Object.getOwnPropertyDescriptor(globalThis,"document");
  const pad={axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false}))};
  Object.defineProperty(globalThis,"navigator",{configurable:true,value:{getGamepads:()=>[pad]}});
  Object.defineProperty(globalThis,"document",{configurable:true,value:{querySelectorAll:()=>[]}});
  const input=Object.create(Input.prototype);
  Object.assign(input,{held:new Set(),touches:new Map(),edges:[],padButtons:[],guardTap:0,
    resetStick(){},openTray(){}});
  try{run(input,pad);}finally{
    if(original)Object.defineProperty(globalThis,"navigator",original);else delete globalThis.navigator;
    if(originalDocument)Object.defineProperty(globalThis,"document",originalDocument);else delete globalThis.document;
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

test("clearing an entrance or focus boundary never invents a second held controller press",()=>{
  for(const button of [0,1,2,3,7,9,12])controller((input,pad)=>{
    pad.buttons[button].pressed=true;
    const first=input.sample(null,39);
    assert.equal(first.pressId,1);
    input.clear();
    assert.equal(input.sample(null,39).act,null,"dismissal must retain physical edge history");
    assert.equal(input.pendingAction,false);
    pad.buttons[button].pressed=false;input.pollGamepad();
    pad.buttons[button].pressed=true;
    const next=input.sample(null,39);
    assert.equal(next.act,first.act);
    assert.equal(next.pressId,2,"only an actual release and press creates a new attempt");
  });
  controller((input,pad)=>{
    pad.buttons[1].pressed=true;
    input.clear();
    assert.equal(input.sample(null,39).act,null,"a held button discovered while opening a menu is already down");
  });
});

test("clearing after a direct chord neither repeats the move nor turns it into Guard",()=>{
  controller((input,pad)=>{
    input.rules=()=>39;
    pad.buttons[5].pressed=pad.buttons[13].pressed=true;
    assert.equal(input.sample(null,39).act,"slam");
    input.clear();
    const held=input.sample(null,39);
    assert.equal(held.act,null);assert.equal(held.guard,false);
    pad.buttons[5].pressed=pad.buttons[13].pressed=false;input.pollGamepad();
    pad.buttons[5].pressed=true;
    assert.equal(input.sample(null,39).guard,true,"a fresh defensive press still takes priority");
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

test("an unsampled strike cannot consume a later short Guard tap in rules 39",()=>{
  controller((input,pad)=>{
    pad.buttons[0].pressed=true;
    input.pollGamepad();
    pad.buttons[0].pressed=false;
    pad.buttons[5].pressed=true;
    input.pollGamepad();
    pad.buttons[5].pressed=false;
    input.pollGamepad();
    assert.deepEqual(input.sample(null,39),{x:0,z:0,guard:false,run:false,act:"punch",pressId:1});
    assert.equal(input.pendingAction,true);
    assert.deepEqual(input.sample(null,39),{x:0,z:0,guard:true,run:false,act:null});
    assert.equal(input.sample(null,39).guard,false);
    pad.buttons[1].pressed=pad.buttons[5].pressed=true;
    input.pollGamepad();
    pad.buttons[1].pressed=pad.buttons[5].pressed=false;
    assert.deepEqual(input.sample(null,39),{x:0,z:0,guard:true,run:false,act:"kick",pressId:2});
    assert.equal(input.pendingAction,false,"a simultaneous Guard modifier is already part of the kick");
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

test("a menu opened between polls discards an unsampled attack and Guard tap",()=>{
  controller((input,pad)=>{
    let active=true;
    input.active=()=>active;
    pad.buttons[1].pressed=pad.buttons[5].pressed=true;
    input.pollGamepad();
    assert.equal(input.pendingAction,true);
    active=false;
    pad.buttons[5].pressed=false;
    pad.buttons[0].pressed=true;
    assert.deepEqual(input.pollGamepad(),{x:0,z:0,guard:false,run:false,act:null});
    assert.equal(input.pendingAction,false);
    active=true;
    assert.deepEqual(input.sample(null,39),{x:0,z:0,guard:false,run:false,act:null});
    pad.buttons[0].pressed=false;
    input.pollGamepad();
    pad.buttons[0].pressed=true;
    const next=input.sample(null,39);
    assert.equal(next.act,"punch");
    assert.equal(next.pressId,2,"menu activity must not reserve a press ID");
  });
});

test("bumper plus Up keeps the guarded Headbutt before rules 32",()=>{
  controller((input,pad)=>{
    input.rules=()=>31;
    pad.buttons[5].pressed=pad.buttons[12].pressed=true;
    input.pollGamepad();
    assert.deepEqual(input.sample(null,31),{x:0,z:0,guard:true,run:false,act:"headbutt"});
    assert.equal(input.sample(null,31).act,null);
  });
});

test("each direct controller chord captures one deliberate move with its press-time direction",()=>{
  for(const rules of [32,38,39])for(const [button,act] of [[12,"kung"],[14,"smack"],[13,"slam"],[15,"drag"]]) {
    controller((input,pad)=>{
      input.rules=()=>rules;
      pad.axes=[-.75,.5];
      pad.buttons[5].pressed=pad.buttons[button].pressed=true;
      input.pollGamepad();input.pollGamepad();
      pad.axes=[1,-1];
      pad.buttons[button].pressed=false;
      input.pollGamepad();
      const command=input.sample(null,rules);
      assert.equal(command.act,act);
      assert.equal(command.x,-.75);assert.equal(command.z,.5);
      assert.equal(command.guard,false,"the direct chord must not become a guarded variant");
      assert.equal(command.pressId,rules===39?1:undefined);
      assert.equal(input.sample(null,rules).act,null);
      pad.buttons[5].pressed=false;input.pollGamepad();
      assert.equal(input.sample(null,rules).guard,false);
      pad.buttons[5].pressed=true;input.pollGamepad();
      assert.equal(input.sample(null,rules).guard,true,"a fresh Guard must still work after a chord");
    });
  }
});

test("Start issues one Fly command without replacing a controller primary",()=>{
  controller((input,pad)=>{
    input.rules=()=>39;
    pad.buttons[9].pressed=true;
    input.pollGamepad();input.pollGamepad();
    const command=input.sample(null,39);
    assert.equal(command.act,"fly");assert.equal(command.pressId,1);
    assert.equal(input.sample(null,39).act,null);
    pad.buttons[9].pressed=false;input.pollGamepad();
    pad.buttons[0].pressed=true;
    assert.equal(input.sample(null,39).act,"punch");
  });
});

test("Fly and Throw have separate defaults and older custom assignments survive migration",()=>{
  const defaults=migrateBindings(null);
  assert.equal(defaults.KeyU,"fly");assert.equal(defaults.KeyY,"throw");
  const legacy={KeyJ:"punch",KeyU:"kick",KeyL:"grapple",KeyH:"action",
    KeyQ:"dodge",Space:"jump",KeyT:"taunt",KeyR:"corner",KeyF:"prop"};
  const original={...legacy},next=migrateBindings(legacy);
  assert.deepEqual(legacy,original,"loading a binding map must not mutate the stored object");
  for(const [key,act] of Object.entries(legacy))assert.equal(next[key],act);
  for(const act of ["headbutt","fly","throw"])assert.equal(Object.values(next).filter(x=>x===act).length,1);
  assert.equal(new Set(Object.values(next)).size,Object.keys(next).length);
  const repair={...defaults,KeyU:"throw",KeyY:"fly"};
  assert.deepEqual(migrateBindings(repair),repair,"an intentional existing U=Throw map stays intact");
  const obsolete={...repair};delete obsolete.KeyY;
  const upgraded=migrateBindings(obsolete);
  assert.equal(upgraded.KeyU,"throw");assert.equal(upgraded.KeyY,"fly");
  const invalid={...legacy,KeyA:"punch"};
  assert.deepEqual(migrateBindings(invalid),defaults,"reserved movement keys never become actions");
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

test("a stick flick between timer polls retains L3 for one tick only",()=>{
  controller((input,pad)=>{
    pad.axes=[.7,-.4];pad.buttons[10].pressed=true;input.pollGamepad(true);
    pad.axes=[0,0];pad.buttons[10].pressed=false;input.pollGamepad(true);
    assert.equal(input.pendingMovement,true);
    assert.deepEqual(input.sample(null,39),{x:.7,z:-.4,run:true,guard:false,act:null});
    assert.equal(input.pendingMovement,false);
    assert.equal(input.sample(null,39).x,0);
    pad.axes=[1,0];assert.equal(input.sample(null,39).x,1);
    input.pollGamepad(true);pad.axes=[0,0];
    assert.equal(input.sample(null,39).x,0);
  });
});

test("stick flicks respect live steering, actions, Guard, expiry and focus",()=>{
  for(const cause of ["steer","attack","guard","expired","pause","legacy","reset","drift"])
    controller((input,pad)=>{
      pad.axes=[cause==="drift"?.18:.8,0];input.pollGamepad(true);pad.axes=[0,0];
      if(cause==="steer")pad.axes=[0,-1];
      if(cause==="attack")pad.buttons[0].pressed=true;
      if(cause==="guard")pad.buttons[5].pressed=true;
      if(cause==="expired")input.padFlick.at-=200;
      if(cause==="pause"){input.active=()=>false;input.pollGamepad(true);input.active=()=>true;}
      if(cause==="reset")input.clear();
      const cmd=input.sample(null,cause==="legacy"?38:39);
      assert.equal(cmd.x,0,cause);
      if(cause==="steer")assert.equal(cmd.z,-1);
      if(cause==="attack")assert.equal(cmd.act,"punch");
      if(cause==="guard")assert.equal(cmd.guard,true);
      assert.equal(input.pendingMovement,false);
    });
});

test("unplugging cancels stick intent and idle timer polls skip control sampling",()=>{
  controller((input,pad)=>{
    pad.axes[0]=1;
    input.pollGamepad(true);
    assert.equal(input.pendingMovement,true);
    navigator.getGamepads=()=>[];
    const read=input.controls.bind(input);
    let reads=0;
    input.controls=pad=>{reads++;return read(pad);};
    for(let i=0;i<125;i++)input.pollGamepad(true);
    assert.equal(reads,0);
    assert.equal(input.pendingMovement,false);
    input.held.add("KeyA");
    assert.equal(input.sample(null,39).x,-1);
    assert.equal(reads,1);
  });
});
