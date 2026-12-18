import test from "node:test";
import assert from "node:assert/strict";
import {Input} from "../src/input.js";

import {createMatch,step,stepMountPractice} from "../src/simulation.js";

function withKeyboard(run) {
  const previous=new Map(["window","document","navigator"].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  const listeners=new Map();
  const node={hidden:true,dataset:{},style:{setProperty(){},removeProperty(){}},
    classList:{toggle(){},add(){},remove(){}},setAttribute(){},addEventListener(){}};
  try {
    Object.defineProperties(globalThis,{
      window:{configurable:true,value:{addEventListener(type,fn){listeners.set(type,fn);}}},
      navigator:{configurable:true,value:{getGamepads:()=>[]}},
      document:{configurable:true,value:{addEventListener(){},getElementById:()=>node,querySelector:()=>node,querySelectorAll:()=>[]}},
    });
    const input=new Input(()=>true,undefined,undefined,()=>39);
    const tap=code=>{
      for(const edge of ["keydown","keyup"])listeners.get(edge)({code,repeat:false,timeStamp:performance.now(),preventDefault(){}});
    };
    return run(input,tap);
  } finally {
    for(const [key,descriptor] of previous)
      if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];
  }
}


function build(seat) {
 const m=createMatch({rules:39,ids:["chad","dale"],mode:"training",drill:"mat",closeStart:true}),a=m.players[seat],d=m.players[1-seat];
 Object.assign(a,{mode:"ready",x:0,z:-1.35,angle:0,stamina:100});
 Object.assign(d,{mode:"down",age:30,duration:150,landed:true,x:0,z:.55,angle:0,stamina:90,hp:100});
 return {m,a,d};
}
function start(seat,advance,mount={act:"jump"}) {
 const {m,a,d}=build(seat),tick=(attack={},defend={})=>advance(m,{[seat]:attack,[1-seat]:defend});
 tick(mount);
 assert.equal(a.action,"mount");
 for(let n=0;n<45&&!a.matPlay?.landed;n++)tick();
 assert.equal(a.mode,"mat");
 assert.ok(a.matPlay?.landed);
 return {m,a,d,tick};
}
test("free local mount stays mounted, takes nine deliberate punches and smacks, holds and explicitly dismounts",()=>{
 for(const seat of [0,1])withKeyboard((input,tap)=>{
  tap("Space");
  const {m,a,d,tick}=start(seat,stepMountPractice,input.sample(null,39));
  const from=m.serial;
  for(let n=0;n<105;n++)tick();
  assert.equal(a.mode,"mat");
  assert.equal(m.serial,from,"waiting does not invent punches");
  for(let i=0;i<9;i++){
   tap("KeyJ");tick(input.sample(a,39));
   assert.ok(a.matPlay.freeStrike);
   const press=a.matPlay.freeStrike.press.pressId;
   if(i===0){tap("KeyJ");tick(input.sample(a,39));assert.equal(a.inputReceipts.findLast(row=>row.pressId===press+1)?.status,"rejected");}
   for(let n=0;n<14;n++)tick(input.sample(a,39));
   assert.equal(a.inputReceipts.findLast(row=>row.pressId===press)?.status,"started");
   assert.equal(a.matPlay.freeCount,i+1);
  }
  assert.equal(m.events.filter(e=>e.mat && e.attacker===seat && /^mat_(left|right)$/.test(e.move) && e.outcome==="hit").length,9);
  tap("KeyB");tick(input.sample(a,39));for(let n=0;n<14;n++)tick();
  assert.ok(m.events.some(e=>e.mat && e.move==="mat_smack" && e.outcome==="hit"));
  tap("KeyL");tick(input.sample(a,39));
  assert.ok(a.matPlay.freeHold);
  const before=d.stamina;
  for(let n=0;n<19;n++)tick();
  assert.ok(a.matPlay.freeHold.pressure>0 && d.stamina<before);
  tap("KeyL");tick(input.sample(a,39));
  assert.equal(a.matPlay.freeHold,null);
  tap("KeyQ");tick(input.sample(a,39));
  assert.equal(a.mode,"ready");
  assert.equal(d.mode,"down");
  assert.ok(m.events.some(e=>e.label==="Dismounted"));
 });
});
test("defender can guard a scheduled strike or escape a hold; normal archived entry still ends at 104",()=>{
 for(const seat of [0,1]){
  const {m,a,d,tick}=start(seat,stepMountPractice);
  tick({act:"punch"},{guard:true});
  for(let n=0;n<7;n++)tick({},{guard:true});
  assert.ok(m.events.some(e=>e.mat && e.attacker===seat && e.outcome==="block"));
  for(let n=0;n<9;n++)tick();
  tick({act:"grapple"});assert.ok(a.matPlay.freeHold);
  tick({},{act:"grapple"});
  assert.equal(a.mode,"stun");
  assert.equal(d.mode,"down");
  assert.ok(m.events.some(e=>e.mat && e.type==="escape"));
  const legacy=start(seat,step);
  for(let n=0;n<110;n++)legacy.tick();
  assert.notEqual(legacy.a.mode,"mat");
  assert.ok(!legacy.m.events.some(e=>e.label==="Dismounted"));
 }
});
test("open-mount runner cannot activate from a non-training match and ordinary step is byte-identical",()=>{
 let a=createMatch({rules:39,closeStart:true}),b=createMatch({rules:39,closeStart:true});
 for(let n=0;n<150;n++){
  const commands={0:n===0?{act:"punch"}:{},1:{guard:true}};
  step(a,commands);stepMountPractice(b,commands);
 }
 assert.equal(JSON.stringify(a),JSON.stringify(b));
});
