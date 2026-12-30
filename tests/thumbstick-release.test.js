import { test } from "node:test";
import assert from "node:assert/strict";
import { bindStick } from "../src/thumbstick.js";

function fixture({captureFails=false}={}) {
  const host = new EventTarget(), doc = new EventTarget();
  const previousWindow=globalThis.window, previousDocument=globalThis.document;
  globalThis.window=host;
  globalThis.document=doc;
  const pad = new EventTarget(), vars = new Map(), cls = new Set();
  const inside = {}, other = {};
  let captured, aims=0;
  Object.assign(pad,{
    style:{setProperty:(k,v)=>vars.set(k,v),removeProperty:k=>vars.delete(k)},
    classList:{add:k=>cls.add(k),remove:(...keys)=>keys.forEach(k=>cls.delete(k)),toggle:(k,on)=>on?cls.add(k):cls.delete(k)},
    getBoundingClientRect:()=>({top:0,left:0,width:100,height:100}),
    setPointerCapture(id){if(captureFails) throw Error("capture unavailable");captured=id;},
    hasPointerCapture:id=>captured===id,
    releasePointerCapture(){captured=undefined;},
    contains:target=>target===inside||target===pad,
  });
  const send=(target,type,data={})=>target.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),data));
  const control=bindStick(pad,()=>true,()=>aims++);
  return {host,doc,pad,inside,other,send,vars,cls,...control,aims:()=>aims,
    restore(){globalThis.window=previousWindow;globalThis.document=previousDocument;}};
}
const neutral={x:0,z:0,run:false};
const start=(f, pointerType="touch")=>f.send(f.pad,"pointerdown",{pointerId:1,pointerType,button:0,buttons:1,clientX:100,clientY:50});
const cleared=f=>{
  assert.deepEqual(f.stick,neutral);
  assert.equal(f.vars.size,0);
  assert.equal(f.cls.size,0);
};
for(const event of ["pointerup","pointercancel"]) {
  test(`clears running on ${event} outside the pad when capture fails`,()=>{
    const f=fixture({captureFails:true});
    try {
      start(f);
      assert.equal(f.stick.run,true);
      f.send(f.host,event,{pointerId:2});
      assert.equal(f.stick.run,true);
      f.send(f.host,event,{pointerId:1});
      cleared(f);
      start(f);
      assert.equal(f.stick.run,true);
    } finally { f.restore(); }
  });
}
test("Safari touch fallback keeps steering when the action thumb releases",()=>{
  const f=fixture();
  try {
    start(f);
    f.send(f.host,"touchend",{touches:[{target:f.inside}]});
    assert.equal(f.stick.run,true);
    f.send(f.host,"touchend",{touches:[{target:f.other}]});
    cleared(f);
    assert.equal(f.aims(),2);
  } finally { f.restore(); }
});
for (const event of ["blur","pagehide","resize","visibilitychange","lostpointercapture","touchcancel"]) {
  test(`clears thumbstick and visual state on ${event}`,()=>{
    const f=fixture();
    try {
      start(f);
      if(event==="visibilitychange"){
        f.doc.visibilityState="visible";
        f.send(f.doc,event);
        assert.equal(f.stick.run,true);
        f.doc.visibilityState="hidden";
        f.send(f.doc,event);
      } else if(event==="lostpointercapture"){
        // A real loss clears the pending capture before notifying the pad.
        f.pad.releasePointerCapture(1);
        f.send(f.pad,event,{pointerId:1});
      } else f.send(f.host,event,{pointerId:1,touches:[]});
      cleared(f);
    } finally { f.restore(); }
  });
}
test("a delayed loss cannot cancel a fresh capture of the same pointer ID",()=>{
  const f=fixture();
  try {
    start(f);
    f.send(f.host,"pointerup",{pointerId:1});
    cleared(f);
    start(f);
    assert.equal(f.pad.hasPointerCapture(1),true);
    const before=f.aims();
    f.send(f.pad,"lostpointercapture",{pointerId:1});
    assert.equal(f.stick.run,true);
    assert.equal(f.aims(),before);
    f.pad.releasePointerCapture(1);
    f.send(f.pad,"lostpointercapture",{pointerId:1});
    cleared(f);
    assert.equal(f.aims(),before+1);
  } finally { f.restore(); }
});
test("mouse movement with no button stops a stuck mouse drag",()=>{
  const f=fixture();
  try {
    start(f,"mouse");
    const data={pointerId:1,pointerType:"mouse",buttons:0};
    // Separate Node targets need the window capture phase delivered explicitly.
    f.send(f.host,"pointermove",{...data,composedPath:()=>[f.pad,f.host]});
    f.send(f.pad,"pointermove",data);
    cleared(f);
  } finally { f.restore(); }
});

for(const pointerType of ["touch","mouse"])test(`${pointerType} steering follows the owner outside the pad after capture failure`,()=>{
  const f=fixture({captureFails:true});
  const outside=(pointerId,clientX,clientY,buttons=1)=>f.send(f.host,"pointermove",{pointerId,pointerType,clientX,clientY,buttons});
  try {
    start(f,pointerType);
    outside(2,-10,50);
    assert.equal(f.stick.x,1,"another pointer must not steer");
    assert.equal(f.aims(),1);
    outside(1,-10,50);
    assert.deepEqual(f.stick,{x:-1,z:0,run:true});
    assert.equal(f.aims(),2);
    f.send(f.host,"pointerup",{pointerId:1});
    outside(1,110,50);
    cleared(f);
    assert.equal(f.aims(),3);
  } finally { f.restore(); }
});
test("a mouse button released outside without pointerup stops steering",()=>{
  const f=fixture({captureFails:true});
  try {
    start(f,"mouse");
    f.send(f.host,"pointermove",{pointerId:1,pointerType:"mouse",buttons:0,clientX:110,clientY:50});
    cleared(f);
    assert.equal(f.aims(),2);
  } finally { f.restore(); }
});
test("window capture does not double-sample movement destined for the pad",()=>{
  const f=fixture();
  try {
    start(f);
    const data={pointerId:1,pointerType:"touch",buttons:1,clientX:50,clientY:100};
    f.send(f.host,"pointermove",{...data,composedPath:()=>[f.pad,f.host]});
    f.send(f.pad,"pointermove",data);
    assert.deepEqual(f.stick,{x:0,z:1,run:true});
    assert.equal(f.aims(),2);
  } finally { f.restore(); }
});

for (const captureFails of [false,true]) {
  test(`releasing the primary mouse button during a chord clears steering (${captureFails?"outside":"captured"})`,()=>{
    const f=fixture({captureFails});
    const target=captureFails?f.host:f.pad;
    const move=buttons=>{
      const data={pointerId:1,pointerType:"mouse",buttons,clientX:-10,clientY:50};
      if(target===f.pad)f.send(f.host,"pointermove",{...data,composedPath:()=>[f.pad,f.host]});
      f.send(target,"pointermove",data);
    };
    try {
      start(f,"mouse");
      move(3);
      assert.deepEqual(f.stick,{x:-1,z:0,run:true},"primary plus secondary still steers");
      move(2);
      cleared(f);
      const releasedAims=f.aims();
      move(3);
      cleared(f);
      assert.equal(f.aims(),releasedAims,"movement cannot reacquire an ended drag");
      start(f,"mouse");
      assert.equal(f.stick.run,true,"fresh primary down reacquires steering");
    } finally { f.restore(); }
  });
}
