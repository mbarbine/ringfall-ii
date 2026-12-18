import test from "node:test";
import assert from "node:assert/strict";
import {Input} from "../src/input.js";
import {actions} from "../src/mat-exchange.js";
import {groundedDefenseCue} from "../src/grounded-defense-cue.js";
import {createMatch,step} from "../src/simulation.js";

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
    return run(input,tap,code=>listeners.get("keydown")({code,repeat:false,timeStamp:performance.now(),preventDefault(){}}));
  } finally {
    for(const [key,descriptor] of previous)
      if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];
  }
}


function drop(defender, age, move="leg_drop", aim={act:"kick"}) {
  const m=createMatch({rules:39,ids:["chad","dale"],closeStart:true}),act=1-defender,f=m.players[act],p=m.players[defender];
  Object.assign(f,{x:0,z:-1.35,angle:0});
  Object.assign(p,{mode:"down",age:30,duration:150,landed:true,x:0,z:.55,angle:0});
  step(m,{[act]:aim,[defender]:{}});
  assert.equal(f.action,move);
  while(p.age<age)step(m,[{},{}]);
  return {m,p,act};
}
const contact=actions.leg_drop.contact;
test("grounded coach shows last Kick that clears the hit and early enough Guard, without deciding for either seat",()=>{
 for(const seat of [0,1])for(const [move,aim] of [["leg_drop",{act:"kick"}],["elbow_drop",{act:"punch"}],["head_plunge",{act:"kick",guard:true}],["senton",{act:"fly"}]])for(const mode of ["roll","guard","late-kick"])withKeyboard((input,tap,hold)=>{
   const {m,p,act}=drop(seat,actions[move].contact-(mode==="roll"?7:6),move,aim);
   const before=JSON.stringify(m);
   assert.equal(groundedDefenseCue(m,p)?.kind,mode==="roll"?"roll":"guard");
   assert.equal(JSON.stringify(m),before);
   if(mode==="guard")hold("KeyI");else tap("KeyK");
   for(let i=0;i<8;i++)step(m,{[act]:{},[seat]:input.sample(p,39)});
   const event=m.events.find(e=>e.mat && e.move===move && e.outcome);
   assert.equal(event?.outcome,mode==="roll"?"evade":mode==="guard"?"block":"hit");
   assert.equal(groundedDefenseCue(m,p),null);
 });
});
test("grounded coach hides unsupported states and never promises defense on empty stamina",()=>{
 const {m,p}=drop(1,contact-4);
 assert.equal(groundedDefenseCue(m,p,true)?.label,"Keep holding Guard");
 assert.equal(groundedDefenseCue(m,{...p,stamina:3})?.kind,"spent");
 assert.equal(groundedDefenseCue({...m,version:38},p),null);
 assert.equal(groundedDefenseCue({...m,lock:{}},p),null);
 assert.equal(groundedDefenseCue(m,{...p,matPlay:{...p.matPlay,id:"mount"}}),null);
});
