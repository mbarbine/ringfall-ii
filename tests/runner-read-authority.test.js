import test from "node:test";
import assert from "node:assert/strict";
import {Input} from "../src/input.js";
import {runnerRead} from "../src/runner-read.js";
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
    return run(input,tap);
  } finally {
    for(const [key,descriptor] of previous)
      if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];
  }
}

test("ordinary timing can intercept a runner; cue does not grant reach",()=>{
  for(const seat of [0,1])
  for(const [key,act] of [["KeyJ","punch"],["KeyK","kick"]])
  for(const closing of [true,false])withKeyboard((input,tap)=>{
    const s=seat===0?1:-1,m=createMatch({rules:39,ids:["chad","dale"],closeStart:true}),f=m.players[seat],p=m.players[1-seat];
    Object.assign(f,{x:0,z:0,angle:s*Math.PI/2});
    Object.assign(p,{x:s*(closing?2.42:1.29),z:0,angle:(closing?-s:s)*Math.PI/2});
    const run={run:true,x:closing?-s:s,z:0};
    for(let t=0;t<12;t++)step(m,{[seat]:{},[1-seat]:run});
    const before=JSON.stringify(m),cue=runnerRead(m,f,p)?.kind;
    assert.equal(JSON.stringify(m),before);
    tap(key);
    let command;
    for(let t=0;t<35;t++){
      const c=input.sample(f,39);
      if(t===0)command=c;
      step(m,{[seat]:c,[1-seat]:run});
    }
    const hits=m.events.filter(e=>e.attacker===seat&&e.defender===1-seat&&e.outcome==="hit");
    assert.equal(command.act,act);
    assert.equal(command.pressId,1);
    assert.equal(cue,closing?"closing":"retreating");
    assert.equal(hits.length,closing?1:0);
  });
});
