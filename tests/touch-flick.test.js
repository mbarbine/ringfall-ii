import {test} from "node:test";
import assert from "node:assert/strict";
import {Input,movementTapWindowMs} from "../src/input.js";
import {currentRules} from "../src/simulation.js";

function setup(){
  const saved=new Map(["window","document","navigator"].map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
  const host=new EventTarget(),doc=new EventTarget(),pad=new EventTarget(),punch=new EventTarget();
  const send=(target,type,attrs={})=>{
    const event=new Event(type,{cancelable:true});
    for(const [name,value] of Object.entries(attrs))Object.defineProperty(event,name,{value});
    target.dispatchEvent(event);
  };
  const classList={add(){},remove(){},toggle(){},contains(){return false;}};
  Object.assign(pad,{getBoundingClientRect:()=>({width:100,height:100,top:0,left:0}),
    classList,contains:node=>node===pad,style:{setProperty(){},removeProperty(){}},
    setPointerCapture(){throw Error("Unavailable");},hasPointerCapture:()=>false});
  Object.assign(punch,{dataset:{control:"punch"},classList,setPointerCapture(){}});
  const empty=Object.assign(new EventTarget(),{hidden:true,classList,setAttribute(){}});
  Object.assign(doc,{getElementById:id=>id==="stick"?pad:empty,
    querySelector:()=>null,querySelectorAll:selector=>selector==="[data-control]"?[punch]:[]});
  for(const [name,value] of Object.entries({window:host,document:doc,navigator:{getGamepads:()=>[]}}))
    Object.defineProperty(globalThis,name,{configurable:true,value});
  let active=true,rules=currentRules;
  const input=new Input(()=>active,null,null,()=>rules);
  const point=(type,id=1,timeStamp=20,target=host)=>send(target,type,{pointerType:"touch",pointerId:id,
    buttons:1,button:0,clientX:100,clientY:50,timeStamp});
  return {input,point,host,pad,punch,send,reset:()=>host.dispatchEvent(new Event("blur")),
    older(){rules=currentRules-1;},deactivate(){active=false;},
    restore(){for(const [name,descriptor] of saved)if(descriptor)Object.defineProperty(globalThis,name,descriptor);
      else delete globalThis[name];}};
}
const start=(f,timeStamp=0)=>f.point("pointerdown",1,timeStamp,f.pad);
const read=f=>f.input.sample(null,currentRules);

test("a quick touch ending outside the pad sets one steering tick, then stops",()=>{
  const f=setup();
  try {
    start(f);f.point("pointerup");
    assert.equal(f.input.stick.x,0,"the visual stick releases immediately");
    assert.equal(f.input.pendingMovement,true);
    const first=read(f);
    assert.equal(first.x,1);
    assert.equal(first.run,true);
    assert.equal(first.act,null);
    assert.equal(read(f).x,0);
    assert.equal(read(f).run,false);
  }finally{f.restore();}
});

test("an already sampled drag, stale touch, old rules or canceled gesture leaves no extra step",()=>{
  for(const kind of ["sampled","long","cancel","lost","blur","resize","hidden","legacy","inactive"]){
    const f=setup();
    try {
      if(kind==="legacy")f.older();
      start(f);
      if(kind==="sampled")assert.equal(read(f).x,1);
      if(kind==="cancel")f.point("pointercancel");
      else if(kind==="lost")f.point("lostpointercapture",1,20,f.pad);
      else if(kind==="blur")f.reset();
      else if(kind==="resize")f.send(f.host,"resize");
      else if(kind==="hidden"){document.visibilityState="hidden";f.send(document,"visibilitychange");}
      else {
        if(kind==="inactive")f.deactivate();
        f.point("pointerup",1,kind==="long"?movementTapWindowMs+1:20);
      }
      assert.equal(read(f).x,0,kind);
      assert.equal(read(f).run,false,kind);
    }finally{f.restore();}
  }
});

test("an explicit move wins without borrowing steering from a completed flick",()=>{
  const f=setup();
  try {
    start(f);f.point("pointerup");f.point("pointerdown",8,21,f.punch);
    const first=read(f);
    assert.equal(first.act,"punch");assert.equal(first.x,0);
    assert.equal(read(f).x,0);
  }finally{f.restore();}
});

test("a stale or interrupted pulse cannot move at the next sample",t=>{
  let now=100;
  t.mock.method(performance,"now",()=>now);
  const f=setup();
  try {
    start(f);f.point("pointerup");
    now+=movementTapWindowMs+1;
    assert.equal(f.input.pendingMovement,false);
    assert.equal(read(f).x,0);
    start(f);f.point("pointerup");f.send(f.host,"pagehide");
    assert.equal(read(f).x,0);
  }finally{f.restore();}
});

test("a Guard already held still cancels the flick, and fallback touchend works once",()=>{
  const f=setup();
  try {
    start(f);
    f.send(f.host,"touchend",{touches:[{target:f.pad}],timeStamp:10});
    assert.equal(f.input.stick.x,1,"the other thumb lifted");
    f.send(f.host,"touchend",{touches:[],timeStamp:20});
    assert.equal(read(f).x,1);
    assert.equal(read(f).x,0);
    start(f);f.point("pointerup");
    f.send(f.host,"keydown",{code:"KeyI",repeat:false});
    const guarding=read(f);
    assert.equal(guarding.guard,true);
    assert.equal(guarding.x,0);
    assert.equal(read(f).x,0);
  }finally{f.restore();}
});
